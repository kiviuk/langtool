// Background script - handles API calls to OpenRouter
// This runs in a secure context without CORS restrictions

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Store for recent checks to avoid duplicate API calls
const recentChecks = new Map();
const CACHE_DURATION = 60000; // 60 seconds

// Handle messages from content scripts
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CHECK_TEXT') {
    checkTextWithAI(message.text, message.context)
      .then(result => {
        sendResponse({ success: true, result });
      })
      .catch(error => {
        console.error('API Error:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true; // Keep channel open for async
  }
});

async function checkTextWithAI(text, context = {}) {
  // Check cache first
  const cacheKey = text.trim().toLowerCase();
  const cached = recentChecks.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < CACHE_DURATION) {
    return cached.result;
  }

  // Clean up expired cache entries
  const now = Date.now();
  for (const [key, value] of recentChecks.entries()) {
    if (now - value.timestamp > CACHE_DURATION) {
      recentChecks.delete(key);
    }
  }

  // Get API key from storage
  const { apiKey, model = 'openai/gpt-4o-mini', temperature = 0.3 } = 
    await browser.storage.local.get(['apiKey', 'model', 'temperature']);
  
  if (!apiKey) {
    throw new Error('OpenRouter API key not configured. Please add it in extension settings.');
  }

const systemPrompt = `You are a helpful writing assistant. Analyze the provided text for:
  1. Grammar and spelling errors
  2. Clarity improvements
  3. Better phrasing suggestions
  4. Tone adjustments
  5. Don't suggest changes that alter the original meaning.
  6. Don't sound like a lawyer, academic, or use overly formal language.
  7. It is 2026 - avoid outdated language or references.
  8. Vocabulary Insights: Identify complex or "fancy" words and suggest simpler synonyms with emojis. For each word, provide:
     - "word": the original word
     - "synonym": a simpler alternative
     - "symbol": an emoji representing the word's "vibe" or category
     - "context": a brief explanation of why the synonym is appropriate.
  
  IMPORTANT: Respond ONLY with valid JSON. Do NOT include any explanatory text before or after the JSON.
  Your response must match this EXACT format:
  {
    "corrections": [
      {
        "original": "text with error",
        "suggestion": "corrected text",
        "explanation": "why this is better",
        "type": "grammar|spelling|style|clarity"
      }
    ],
    "rephrasing": [
      {
        "original": "original sentence",
        "alternatives": ["better version 1", "better version 2"],
        "context": "brief explanation"
      }
    ],
    "vocabulary": [
      {
        "word": "utilize",
        "synonym": "use",
        "symbol": "🛠️",
        "context": "Simpler and more direct."
      },
      {
        "word": "consequently",
        "synonym": "so",
        "symbol": "🔗",
        "context": "A casual way to show cause/effect."
      }
    ],
    "general_tips": ["..."]
  }
  
  Only include items that genuinely need improvement. If the text is good, return empty arrays. Be concise and helpful.
  Ensure all strings are properly escaped with double quotes and commas are placed correctly between array items and object properties.`;

  const userPrompt = `Please review this text and provide suggestions:

"""${text}"""

${context.sentence ? `This is part of a larger sentence: "${context.sentence}"` : ''}
${context.paragraph ? `Full paragraph context: "${context.paragraph}"` : ''}

Respond with JSON only.`;

  try {
    const requestBody = {
      model: model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: temperature,
      max_tokens: 1000
    };

    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://localhost',
        'X-Title': 'AI Writing Assistant'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    
    if (!content) {
      throw new Error('Empty response from API');
    }

    const result = parseAIResponse(content);

    // Validate result structure
    result.corrections = result.corrections || [];
    result.rephrasing = result.rephrasing || [];
    result.general_tips = result.general_tips || [];

    // Cache the result
    recentChecks.set(cacheKey, { result, timestamp: Date.now() });

    return result;
  } catch (error) {
    console.error('OpenRouter API Error:', error);
    throw error;
  }
}

function parseAIResponse(content) {
  let result;

  // Method 1: Try direct JSON parsing
  try {
    result = JSON.parse(content);
    return result;
  } catch (e) {
    console.log('Direct JSON parse failed, attempting extraction...');
  }

  // Method 2: Extract JSON from markdown code blocks
  const markdownJsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (markdownJsonMatch) {
    try {
      result = JSON.parse(markdownJsonMatch[1].trim());
      return result;
    } catch (e) {
      console.log('Markdown JSON extraction failed');
    }
  }

  // Method 3: Find first complete JSON object
  const jsonMatch = content.match(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/);
  if (jsonMatch) {
    try {
      result = JSON.parse(jsonMatch[0]);
      return result;
    } catch (e) {
      console.log('Simple JSON extraction failed');
    }
  }

  // Method 4: Try to fix common JSON errors
  const fixedJson = attemptJsonFix(content);
  if (fixedJson) {
    return fixedJson;
  }

  // Method 5: Fallback to empty result
  console.warn('Could not parse AI response, returning empty result');
  return {
    corrections: [],
    rephrasing: [],
    general_tips: []
  };
}

function attemptJsonFix(content) {
  // Remove any non-JSON content before and after the JSON
  let cleanContent = content.trim();

  // Remove common prefixes
  const prefixes = ['```json', '```', 'Here is the response:', 'Response:', 'Result:'];
  prefixes.forEach(prefix => {
    if (cleanContent.startsWith(prefix)) {
      cleanContent = cleanContent.substring(prefix.length).trim();
    }
  });

  // Remove common suffixes
  const suffixes = ['```', 'End of response'];
  suffixes.forEach(suffix => {
    if (cleanContent.endsWith(suffix)) {
      cleanContent = cleanContent.substring(0, cleanContent.length - suffix.length).trim();
    }
  });

  // Try to find the JSON object boundaries
  const firstBrace = cleanContent.indexOf('{');
  const lastBrace = cleanContent.lastIndexOf('}');

  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleanContent = cleanContent.substring(firstBrace, lastBrace + 1);
  }

  // Fix trailing commas in arrays and objects
  cleanContent = cleanContent
    .replace(/,\s*}/g, '}')
    .replace(/,\s*]/g, ']')
    .replace(/"\s*,\s*"/g, '", "')
    .replace(/\[\s*,/g, '[');

  try {
    const result = JSON.parse(cleanContent);
    console.log('Successfully fixed and parsed JSON');
    return result;
  } catch (e) {
    console.log('JSON fix attempt failed:', e.message);
    return null;
  }
}
