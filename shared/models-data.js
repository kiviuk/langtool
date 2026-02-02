// Model data shared between options page and content scripts
// This file contains both the model IDs/names and their categorization

const MODEL_DATA = {
  // Model ID to display name mapping
  'google/gemini-2.0-flash-001': 'Gemini 2.0 Flash',
  'meta-llama/llama-3.3-70b-instruct:free': 'Llama 3.3 70B Free',
  'deepseek/deepseek-v3:free': 'DeepSeek V3 Free',
  'openai/gpt-4o-mini': 'GPT-4o Mini',
  'anthropic/claude-sonnet-4': 'Claude 4 Sonnet',
  'anthropic/claude-opus-4': 'Claude 4 Opus',
  'qwen/qwen3-235b-a22b-2507': 'Qwen3 235B',
  'google/gemini-2.0-flash-lite-001': 'Gemini 2.0 Flash Lite',
  'deepseek/deepseek-v3': 'DeepSeek V3',
  'meta-llama/llama-3.3-70b-instruct': 'Llama 3.3 70B',
  'google/gemini-2.5-pro': 'Gemini 2.5 Pro',
  'tngtech/deepseek-r1t2-chimera:free': 'DeepSeek R1T2 Free',
  'qwen/qwen3-coder:free': 'Qwen3 Coder Free',
  'nvidia/nemotron-3-nano-30b-a3b:free': 'Nemotron 3 Nano 30B Free'
};

// Model categories for grouping in UI
const MODEL_CATEGORIES = [
  {
    label: '🆓 Free Models',
    models: [
      'meta-llama/llama-3.3-70b-instruct:free',
      'deepseek/deepseek-v3:free',
      'tngtech/deepseek-r1t2-chimera:free',
      'qwen/qwen3-coder:free',
      'nvidia/nemotron-3-nano-30b-a3b:free',
      'google/gemini-2.0-flash-lite-001'
    ],
    descriptions: {
      'meta-llama/llama-3.3-70b-instruct:free': 'Strong open model',
      'deepseek/deepseek-v3:free': 'Very capable, cheap',
      'tngtech/deepseek-r1t2-chimera:free': 'Creative/story focused',
      'qwen/qwen3-coder:free': 'Coding specialist',
      'nvidia/nemotron-3-nano-30b-a3b:free': 'NVIDIA\'s new small model',
      'google/gemini-2.0-flash-lite-001': 'Fast & lightweight'
    }
  },
  {
    label: '⚖️ Balanced (Quality + Speed)',
    models: [
      'google/gemini-2.0-flash-001',
      'deepseek/deepseek-v3',
      'meta-llama/llama-3.3-70b-instruct',
      'qwen/qwen3-235b-a22b-2507',
      'openai/gpt-4o-mini'
    ],
    descriptions: {
      'google/gemini-2.0-flash-001': 'Fast, 1M context, multimodal',
      'deepseek/deepseek-v3': 'Very cheap & capable',
      'meta-llama/llama-3.3-70b-instruct': 'Strong open model, good price',
      'qwen/qwen3-235b-a22b-2507': 'Top open model, frequent updates',
      'openai/gpt-4o-mini': 'Reliable, affordable'
    }
  },
  {
    label: '🏆 Premium Quality',
    models: [
      'anthropic/claude-sonnet-4',
      'anthropic/claude-opus-4',
      'google/gemini-2.5-pro'
    ],
    descriptions: {
      'anthropic/claude-sonnet-4': 'Best overall quality',
      'anthropic/claude-opus-4': 'Maximum quality (expensive)',
      'google/gemini-2.5-pro': 'Premium, large context'
    }
  }
];

// Helper function to get model display name
function getModelDisplayName(modelId) {
  return MODEL_DATA[modelId] || modelId;
}

// Export for browser environment
if (typeof window !== 'undefined') {
  window.AI_WRITING_ASSISTANT_MODELS = {
    MODEL_DATA,
    MODEL_CATEGORIES,
    getModelDisplayName
  };
}