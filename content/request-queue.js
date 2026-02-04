// API request queue and processing

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;
  const getErrorHandler = () => window.AI_WRITING_ASSISTANT.errorHandler;

  // ───────────────────────────────────────────────────────────────
  // REQUEST QUEUE MANAGEMENT
  // ───────────────────────────────────────────────────────────────

  let currentAbortController = null;

  async function requestCheck(text, input, isForced = false, synonymsOnly = false) {
    console.log('[Request Queue] requestCheck called with text:', text.substring(0, 50), 'synonymsOnly:', synonymsOnly);
    const state = getState();
    
    // Abort any ongoing request
    if (currentAbortController) {
      currentAbortController.abort('New request started');
      currentAbortController = null;
    }
    
    state.requestQueue.push({ text, input, isForced, synonymsOnly });
    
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
      const { text, input, isForced, synonymsOnly } = state.requestQueue.shift();
      await performRequest(text, input, isForced, synonymsOnly);
    }
    
    state.isProcessingQueue = false;
  }

  async function performRequest(text, input, isForced = false, synonymsOnly = false) {
    const state = getState();
    const errorHandler = getErrorHandler();
    
    if (state.isChecking && !isForced) return;
    
    if (isForced && !state.isDashboardOpen) {
      // Use error handler wrapper for dashboard display
      const safeDisplay = errorHandler?.wrapSync(() => {
        window.AI_WRITING_ASSISTANT.dashboard.displaySuggestions(
          { corrections: [], rephrasing: [], vocabulary: [] }, 
          input
        );
      }, { module: 'request-queue', function: 'performRequest.dashboardDisplay', showToast: false }) || 
      (() => {
        try {
          window.AI_WRITING_ASSISTANT.dashboard.displaySuggestions(
            { corrections: [], rephrasing: [], vocabulary: [] }, 
            input
          );
        } catch (e) {
          console.error('[Request Queue] Error displaying dashboard:', e);
        }
      });
      
      safeDisplay();
    }
    
    state.isChecking = true;
    const container = document.getElementById('ai-writing-assistant-popup');
    if (container) {
      const wrapper = container.querySelector('.ai-main-wrapper');
      const rb = container.querySelector('.ai-refresh-btn');
      if (wrapper) wrapper.classList.add('ai-loading-state');
      if (rb) rb.innerHTML = '<div class="ai-loading-spinner"></div>';
    }

    try {
      console.log('[Request Queue] Sending message CHECK_TEXT for text length:', text.length, 'synonymsOnly:', synonymsOnly);
      
      // Create new AbortController for this request
      currentAbortController = new AbortController();
      const signal = currentAbortController.signal;
      
      const response = await browser.runtime.sendMessage({
        type: 'CHECK_TEXT',
        text: text,
        context: { paragraph: text, force: isForced, synonymsOnly }
      });
      
      // Check if request was aborted
      if (signal.aborted) {
        console.log('[Request Queue] Request was aborted');
        return;
      }
      
      console.log('[Request Queue] Response received:', !!response.success);
      
      if (response.success && response.result) {
        state.currentResults = response.result;
        state.lastCheckedTextLength = text.length;
        
        if (state.isDashboardOpen) {
          errorHandler?.wrapSync(() => {
            // For synonyms-only requests, only update vocabulary section
            if (synonymsOnly) {
              updateVocabularySection(response.result, input);
            } else {
              window.AI_WRITING_ASSISTANT.dashboard.renderDashboardContent(response.result, input);
            }
          }, { module: 'request-queue', function: 'performRequest.renderDashboard', showToast: false })();
        } else {
          errorHandler?.wrapSync(() => {
            window.AI_WRITING_ASSISTANT.notifications.showIndicator(input, response.result);
          }, { module: 'request-queue', function: 'performRequest.showIndicator', showToast: false })();
        }
      } else if (response.error) {
        showError(response.error, input);
      }
    } catch (error) {
      // Don't show error for aborted requests
      if (error.name === 'AbortError' || error.message?.includes('aborted')) {
        console.log('[Request Queue] Request aborted normally');
        return;
      }
      
      errorHandler?.logAndNotify(error, {
        module: 'request-queue',
        function: 'performRequest',
        inputType: input?.tagName,
        textLength: text?.length,
        isForced,
        synonymsOnly
      }, true);
      showError(error.message || 'Connection error', input);
    } finally {
      state.isChecking = false;
      if (container) {
        const wrapper = container.querySelector('.ai-main-wrapper');
        const rb = container.querySelector('.ai-refresh-btn');
        if (wrapper) wrapper.classList.remove('ai-loading-state');
        if (rb) rb.innerHTML = '🔄';
      }
      currentAbortController = null;
    }
  }

  function updateVocabularySection(result, input) {
    const container = document.getElementById('ai-writing-assistant-popup');
    if (!container) return;
    
    const rightCol = container.querySelector('.ai-col-right');
    if (!rightCol) return;
    
    // Update only the vocabulary section
    rightCol.innerHTML = '<div class="section-title">Vocabulary</div>';
    
    if (result.vocabulary?.length > 0) {
      result.vocabulary.forEach(item => {
        const card = document.createElement('div');
        card.className = 'vocab-card';
        card.innerHTML = `<div class="vocab-symbol">${item.symbol || '📖'}</div><div class="vocab-info"><div class="vocab-original">${item.word}</div><div class="vocab-synonym"><strong>${item.synonym}</strong></div>${item.context ? `<div class="vocab-context">${item.context}</div>` : ''}</div>`;
        card.onclick = () => window.AI_WRITING_ASSISTANT.replacement.applyCorrection(input, item.word, item.synonym, card, 'vocabulary');
        rightCol.appendChild(card);
      });
    } else {
      rightCol.innerHTML += '<div class="empty-state">No synonyms.</div>';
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
    showError,
    getCurrentAbortController: () => currentAbortController
  };

})();
