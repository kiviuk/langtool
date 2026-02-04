const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

const recentChecks = new Map();
const CACHE_DURATION = 60000;
const MAX_RETRIES = 2;
const RETRY_DELAY = 1000;

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'OPEN_OPTIONS') {
    browser.runtime.openOptionsPage();
    return;
  }
  if (message.type === 'CHECK_TEXT') {
    checkTextWithAI(message.text, message.context)
      .then(result => sendResponse({ success: true, result }))
      .catch(error => {
        console.error('API Error:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
});

async function checkTextWithAI(text, context = {}) {
  const cacheKey = text.trim().toLowerCase();
  const synonymsOnly = context.synonymsOnly || false;
  
  if (!context.force) {
    const cached = recentChecks.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp) < CACHE_DURATION) {
      return cached.result;
    }
  }

  const now = Date.now();
  for (const [key, value] of recentChecks.entries()) {
    if (now - value.timestamp > CACHE_DURATION) recentChecks.delete(key);
  }

  const { apiKey, model: savedModel = 'openai/gpt-4o-mini', temperature = 0.3 } =
    await browser.storage.local.get(['apiKey', 'model', 'temperature']);

  const model = context.model || savedModel;
  
  if (!apiKey) throw new Error('API key missing in settings.');

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await performAPIRequest(text, model, temperature, apiKey, synonymsOnly);
      recentChecks.set(cacheKey, { result, timestamp: Date.now() });
      return result;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES && isRetryableError(error)) {
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

function isRetryableError(error) {
  const message = error.message.toLowerCase();
  return message.includes('network') || 
         message.includes('timeout') || 
         message.includes('503') ||
         message.includes('502') ||
         message.includes('429') ||
         message.includes('rate');
}

async function performAPIRequest(text, model, temperature, apiKey, synonymsOnly = false) {

  let systemPrompt, userPrompt;
  
  if (synonymsOnly) {
    // Synonyms-only mode: only request vocabulary suggestions
    systemPrompt = `You are a professional writing coach. Return ONLY valid JSON with synonyms.
    
    CRITICAL RULES:
    1. Provide 3-5 relevant synonyms for the given word or phrase.
    2. Include an appropriate emoji in the "symbol" field.
    3. "synonym" field: plain text only, no emojis.
    4. Format:
    {
      "vocabulary": [
        {"word": "...", "synonym": "plain text only", "symbol": "Emoji Here", "context": "explain usage"},
        {"word": "...", "synonym": "plain text only", "symbol": "Emoji Here", "context": "explain usage"}
      ]
    }`;
    
    userPrompt = `Provide 3-5 synonyms for: """${text}"""\nReturn JSON with vocabulary array only.`;
  } else {
    // Full review mode
    systemPrompt = `You are a professional writing coach. Analyze text and return ONLY valid JSON.

    CRITICAL RULES:
    1. If the text is in a foreign language (not English), automatically translate it to English.
    2. The "corrections" array should contain grammar/spelling fixes.
    3. The "rephrasing" array should ONLY suggest alternatives for text that is genuinely awkward, unclear, or unnatural.
    4. DO NOT suggest rephrasing for text that is already clear and natural, even if alternatives exist.
    5. "helps to engage", "it is also", "in order to" etc. are perfectly fine - do NOT flag these.
    6. Only flag truly awkward phrasing like: "the reason why is because", "due to the fact that", or sentences that don't flow.
    7. "suggestion" and "synonym" fields: plain text only, no emojis.
    8. Put emojis ONLY in the "symbol" field for vocabulary items.
    9. Format:
    {
      "corrections": [{"original": "...", "suggestion": "plain text only", "explanation": "...", "type": "..."}],
      "rephrasing": [{"original": "...", "alternatives": ["...", "..."]}],
      "vocabulary": [{"word": "...", "synonym": "plain text only", "symbol": "Emoji Here", "context": "..."}]
    }
    10. If text is a SINGLE WORD, focus on the "vocabulary" array with 3-5 synonyms as separate items.
    11. If text is perfect and has no issues, return: { "rephrasing": [{"original": "perfect", "alternatives": ["This sentence is already clear and well-written!"]}] }
    12. Only return the "perfect" message when truly nothing can be improved.`;

    const isSingleWord = text.trim().split(/\s+/).length === 1;
    userPrompt = isSingleWord 
      ? `Provide 3-5 synonyms for this word: """${text}"""\nReturn JSON with vocabulary array only.`
      : `Review this text: """${text}"""\nRespond with JSON only.`;
  }

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'AI Writing Assistant'
      },
      body: JSON.stringify({
        model: model,
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
        temperature: temperature
      })
    });

    if (!response.ok) {
      let errorMsg = `API error: ${response.status}`;
      try {
        const errorBody = await response.json();
        errorMsg = errorBody.error?.message || errorBody.message || JSON.stringify(errorBody);
      } catch (e) {
        try {
          const text = await response.text();
          errorMsg = text || `API error: ${response.status}`;
        } catch (e2) {}
      }
      console.error('OpenRouter Error:', errorMsg);
      throw new Error(errorMsg);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty response from API');
    
    return parseAIResponse(content);
  } catch (error) {
    throw error;
  }
}

function parseAIResponse(content) {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    return JSON.parse(jsonMatch ? jsonMatch[0] : content);
  } catch (e) {
    return { corrections: [], rephrasing: [], vocabulary: [] };
  }
}
