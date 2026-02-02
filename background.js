// Background script - handles API calls to OpenRouter
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

const recentChecks = new Map();
const CACHE_DURATION = 60000;

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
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

  const { apiKey, model = 'openai/gpt-4o-mini', temperature = 0.3 } = 
    await browser.storage.local.get(['apiKey', 'model', 'temperature']);
  
  if (!apiKey) throw new Error('API key missing in settings.');

  const systemPrompt = `You are a professional writing coach. Analyze text and return ONLY valid JSON.

  CRITICAL RULES:
  1. If the text is in a foreign language (not English), automatically translate it to English.
  2. The "original" field should contain the original foreign text, and "suggestion" should contain the English translation.
  3. "suggestion" and "synonym" fields MUST NOT contain emojis, icons, or symbols. They must be plain text only.
  4. Put emojis ONLY in the "symbol" field for visual display in the dashboard.
  5. Format:
  {
    "corrections": [{"original": "...", "suggestion": "plain text only", "explanation": "...", "type": "..."}],
    "rephrasing": [{"original": "...", "alternatives": ["..."]}],
    "vocabulary": [{"word": "...", "synonym": "plain text only", "symbol": "Emoji Here", "context": "..."}]
  }
  Vocabulary Rules: Find weak/boring words and suggest vibrant synonyms with emojis.
  If the text is perfect, return empty arrays.`;

  const userPrompt = `Review this text: """${text}"""\nRespond with JSON only.`;

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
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

    const data = await response.json();
    const result = parseAIResponse(data.choices?.[0]?.message?.content || '{}');
    recentChecks.set(cacheKey, { result, timestamp: Date.now() });
    return result;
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
