// Input detection - finding text inputs, YouTube support, attaching listeners

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  // Access state and utils directly (they're loaded before this module)
  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;

  // ───────────────────────────────────────────────────────────────
  // YOUTUBE-SPECIFIC SELECTORS
  // ───────────────────────────────────────────────────────────────

  const YT_COMMENT_SELECTORS = [
    'ytd-comment-renderer',
    'ytd-comment-simplebox-renderer',
    '#contenteditable-root',
    '.comment-simplebox-renderer'
  ];

  // ───────────────────────────────────────────────────────────────
  // INPUT DETECTION
  // ───────────────────────────────────────────────────────────────

  function findAllTextInputs(root = document) {
    const state = getState();
    const inputs = [];
    root.querySelectorAll('input[type="text"], input[type="search"], textarea, [contenteditable="true"]').forEach(el => {
      if (!state.processedInputs.has(el)) inputs.push(el);
    });
    
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.shadowRoot) {
        inputs.push(...findAllTextInputs(node.shadowRoot));
      }
    }
    return inputs;
  }

  function pollForYouTubeInputs() {
    if (!location.hostname.includes('youtube.com') && !location.hostname.includes('youtubekids.com')) return;
    
    const state = getState();
    YT_COMMENT_SELECTORS.forEach(sel => {
      document.querySelectorAll(sel).forEach(container => {
        let editable = container.querySelector('[contenteditable="true"]');
        if (!editable && container.shadowRoot) {
          editable = container.shadowRoot.querySelector('[contenteditable="true"]');
        }
        if (editable && !state.processedInputs.has(editable)) {
          attachInputListener(editable);
        }
      });
    });
  }

  function processAllInputs() {
    if (!window.AI_WRITING_ASSISTANT.notifications || !window.AI_WRITING_ASSISTANT.requestQueue) {
      console.warn('[Input Detection] Modules not ready, deferring processAllInputs');
      setTimeout(processAllInputs, 100);
      return;
    }
    findAllTextInputs().forEach(attachInputListener);
    pollForYouTubeInputs();
  }

  // ───────────────────────────────────────────────────────────────
  // INPUT LISTENER ATTACHMENT
  // ───────────────────────────────────────────────────────────────

  function attachInputListener(input) {
    const state = getState();
    if (state.processedInputs.has(input)) return;
    state.processedInputs.add(input);
    
    input.addEventListener('input', () => {
      const state = getState();
      state.activeInput = input;
      if (state.debounceTimers.has(input)) {
        clearTimeout(state.debounceTimers.get(input));
      }
      const timer = setTimeout(() => handleTextInput(input), state.DEBOUNCE_DELAY);
      state.debounceTimers.set(input, timer);
    });
    
    input.addEventListener('blur', () => {
      setTimeout(() => {
        const state = getState();
        if (!state.isDashboardOpen && window.AI_WRITING_ASSISTANT.notifications) {
          window.AI_WRITING_ASSISTANT.notifications.hideIndicator();
        }
      }, 200);
    });
  }

  function handleTextInput(input) {
    const state = getState();
    const utils = getUtils();
    
    if (!window.AI_WRITING_ASSISTANT.requestQueue || !window.AI_WRITING_ASSISTANT.notifications) {
      console.warn('[Input Detection] Modules not ready yet');
      return;
    }
    
    const text = utils.getInputText(input);
    if (state.isDashboardOpen) {
      const delta = Math.abs(text.length - state.lastCheckedTextLength);
      if (delta > state.REFRESH_THRESHOLD) {
        window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(text, input);
      }
      return;
    }
    if (text.length < state.MIN_LENGTH) {
      window.AI_WRITING_ASSISTANT.notifications.hideIndicator();
      return;
    }
    window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(text, input);
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.inputDetection = {
    findAllTextInputs,
    pollForYouTubeInputs,
    processAllInputs,
    attachInputListener,
    handleTextInput
  };

})();
