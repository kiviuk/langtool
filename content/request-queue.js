// API request queue and processing

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;

  // ───────────────────────────────────────────────────────────────
  // REQUEST QUEUE MANAGEMENT
  // ───────────────────────────────────────────────────────────────

  async function requestCheck(text, input, isForced = false) {
    console.log('[Request Queue] requestCheck called with text:', text.substring(0, 50));
    const state = getState();
    state.requestQueue.push({ text, input, isForced });
    
    while (state.requestQueue.length > 1) {
      state.requestQueue.shift();
    }
    
    processQueue();
  }

  async function processQueue() {
    const state = getState();
    if (state.isProcessingQueue) return;
    state.isProcessingQueue = true;
    
    while (state.requestQueue.length > 0) {
      const { text, input, isForced } = state.requestQueue.shift();
      await performRequest(text, input, isForced);
    }
    
    state.isProcessingQueue = false;
  }

  async function performRequest(text, input, isForced = false) {
    const state = getState();
    if (state.isChecking && !isForced) return;
    
    if (isForced && !state.isDashboardOpen) {
      window.AI_WRITING_ASSISTANT.dashboard.displaySuggestions(
        { corrections: [], rephrasing: [], vocabulary: [] }, 
        input
      );
    }
    
    state.isChecking = true;
    const container = document.getElementById('ai-writing-assistant-popup');
    if (container) {
      container.querySelector('.ai-main-wrapper').classList.add('ai-loading-state');
      const rb = container.querySelector('.ai-refresh-btn');
      if (rb) rb.innerHTML = '<div class="ai-loading-spinner"></div>';
    }

    try {
      const response = await browser.runtime.sendMessage({
        type: 'CHECK_TEXT',
        text: text,
        context: { paragraph: text, force: isForced }
      });
      
      if (response.success && response.result) {
        state.currentResults = response.result;
        state.lastCheckedTextLength = text.length;
        
        if (state.isDashboardOpen) {
          window.AI_WRITING_ASSISTANT.dashboard.renderDashboardContent(response.result, input);
        } else {
          window.AI_WRITING_ASSISTANT.notifications.showIndicator(input, response.result);
        }
      } else if (response.error) {
        showError(response.error, input);
      }
    } catch (error) {
      showError(error.message || 'Connection error', input);
    } finally {
      state.isChecking = false;
      if (container) {
        container.querySelector('.ai-main-wrapper').classList.remove('ai-loading-state');
        const rb = container.querySelector('.ai-refresh-btn');
        if (rb) rb.innerHTML = '🔄';
      }
    }
  }

  function showError(message, input) {
    const container = document.getElementById('ai-writing-assistant-popup');
    if (!container) {
      window.AI_WRITING_ASSISTANT.dashboard.displaySuggestions(
        { corrections: [], rephrasing: [], vocabulary: [] }, 
        input
      );
      return;
    }
    const wrapper = container.querySelector('.ai-main-wrapper');
    if (wrapper) {
      wrapper.innerHTML = `
        <div class="ai-col-left">
          <div class="suggestion-section">
            <div class="section-title">Error</div>
            <div class="suggestion-item" style="background: #fef2f2; border-color: #fecaca;">
              <div style="color: #dc2626; font-size: 12px;">${message}</div>
              <button class="all-clear-refresh" onclick="location.reload()" style="margin-top: 8px;">Retry</button>
            </div>
          </div>
        </div>
        <div class="ai-col-right"></div>`;
    }
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.requestQueue = {
    requestCheck,
    processQueue,
    performRequest,
    showError
  };

})();
