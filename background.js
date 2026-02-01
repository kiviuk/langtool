// Background script - handles API calls to OpenRouter
// This runs in a secure context without CORS restrictions

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Store for recent checks to avoid duplicate API calls
const recentChecks = new Map();
const CACHE_DURATION = 60000; // 60 seconds

// Clean up old cache entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of recentChecks.entries()) {
    if (now - value.timestamp > CACHE_DURATION) {
      recentChecks.delete(key);
    }
  }
}, 60000);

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
6. Don't sound like a Lawyer or academic or use overly formal language.
7. It is 2026 avoid outdated language or references.

Respond with a JSON object in this exact format:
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
  "general_tips": ["tip 1", "tip 2"]
}

Only include items that genuinely need improvement. If the text is good, return empty arrays. Be concise and helpful.`;

  const userPrompt = `Please review this text and provide suggestions:

"""${text}"""

${context.sentence ? `This is part of a larger sentence: "${context.sentence}"` : ''}
${context.paragraph ? `Full paragraph context: "${context.paragraph}"` : ''}`;

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://localhost',
        'X-Title': 'AI Writing Assistant'
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: temperature,
        max_tokens: 1000,
        response_format: { type: 'json_object' }
      })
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

    let result;
    try {
      result = JSON.parse(content);
    } catch (e) {
      // If JSON parsing fails, try to extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        result = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Could not parse AI response');
      }
    }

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
