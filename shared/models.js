// Model ID to display name mapping
// Uses shared models-data.js as single source of truth

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  // Use shared model data if available, otherwise fallback
  const MODEL_NAMES = window.AI_WRITING_ASSISTANT_MODELS?.MODEL_DATA || {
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

  // Helper function to get model display name
  function getModelDisplayName(modelId) {
    return MODEL_NAMES[modelId] || modelId;
  }

  // Export to global namespace
  window.AI_WRITING_ASSISTANT.models = {
    MODEL_NAMES,
    getModelDisplayName
  };

})();
