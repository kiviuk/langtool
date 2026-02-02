// UI Notifications - flash, toasts, and indicators

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;

  // ───────────────────────────────────────────────────────────────
  // FLASH DURATION CALCULATION
  // ───────────────────────────────────────────────────────────────

  function calculateFlashDuration(originalText, replacementText) {
    const original = (originalText || '').trim();
    const replacement = (replacementText || '').trim();
    const combinedLength = original.length + replacement.length;
    
    if (combinedLength < 20) {
      return 1500;
    } else if (combinedLength < 50) {
      return 2500;
    } else if (combinedLength < 100) {
      return 3500;
    } else if (combinedLength < 150) {
      return 4500;
    } else {
      return 6000;
    }
  }

  function dismissFlash(flash) {
    const state = getState();
    if (state.flashAutoRemoveTimer) {
      clearTimeout(state.flashAutoRemoveTimer);
      state.flashAutoRemoveTimer = null;
    }
    if (flash && flash.parentNode) {
      flash.remove();
    }
    if (state.currentFlash === flash) {
      state.currentFlash = null;
    }
  }

  // ───────────────────────────────────────────────────────────────
  // ERROR TOAST
  // ───────────────────────────────────────────────────────────────

  function showErrorToast(message, input, options = {}) {
    const toast = document.createElement('div');
    toast.className = 'ai-error-toast';
    toast.innerHTML = `
      <div class="ai-error-toast-content">
        <span class="ai-error-toast-icon">⚠️</span>
        <span class="ai-error-toast-message">${message}</span>
      </div>
      ${options.action ? `<button class="ai-error-toast-action">${options.action}</button>` : ''}
    `;
    
    const inputRect = input.getBoundingClientRect();
    const toastWidth = 320;
    
    let top = inputRect.bottom + window.scrollY + 10;
    let left = inputRect.left + window.scrollX + (inputRect.width / 2) - (toastWidth / 2);
    
    if (left < 10) left = 10;
    if (left + toastWidth > window.innerWidth - 10) {
      left = window.innerWidth - toastWidth - 10;
    }
    
    toast.style.cssText = `
      position: absolute;
      top: ${top}px;
      left: ${left}px;
      background: rgba(251, 146, 60, 0.95);
      color: white;
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 13px;
      z-index: 2147483648;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      max-width: ${toastWidth}px;
      animation: flashFadeInOut 4s ease-out forwards;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    `;
    
    document.body.appendChild(toast);
    
    if (options.onClick) {
      const actionBtn = toast.querySelector('.ai-error-toast-action');
      if (actionBtn) {
        actionBtn.onclick = () => {
          options.onClick();
          toast.remove();
        };
      }
    }
    
    const closeToast = () => toast.remove();
    toast.onclick = closeToast;
    
    setTimeout(closeToast, 4000);
  }

  // ───────────────────────────────────────────────────────────────
  // REPLACEMENT FLASH
  // ───────────────────────────────────────────────────────────────

  function showReplacementFlash(input, replacementText, originalText = '') {
    const state = getState();
    if (state.currentFlash) {
      dismissFlash(state.currentFlash);
    }
    
    const duration = calculateFlashDuration(originalText, replacementText);
    
    const flash = document.createElement('div');
    flash.className = 'ai-replacement-flash';
    
    const truncate = (text, maxLen = 30) => {
      if (!text) return '';
      return text.length > maxLen ? text.substring(0, maxLen) + '...' : text;
    };
    
    const contentHtml = originalText
      ? `<span style="text-decoration: line-through; opacity: 0.7;">${truncate(originalText)}</span> → <span>${truncate(replacementText)}</span>`
      : `✓ ${truncate(replacementText)}`;
    
    flash.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
        <div style="flex: 1;">${contentHtml}</div>
        <span class="ai-flash-dismiss-hint">✕</span>
      </div>
    `;
    
    const inputRect = input.getBoundingClientRect();
    const flashWidth = 300;
    const flashHeight = 50;
    
    let top = inputRect.bottom + window.scrollY + 10;
    let left = inputRect.left + window.scrollX + (inputRect.width / 2) - (flashWidth / 2);
    
    if (top + flashHeight > window.innerHeight + window.scrollY - 20) {
      top = inputRect.top + window.scrollY - flashHeight - 10;
    }
    
    if (left < 10) left = 10;
    if (left + flashWidth > window.innerWidth - 10) {
      left = window.innerWidth - flashWidth - 10;
    }
    
    flash.style.cssText = `
      position: absolute;
      top: ${top}px;
      left: ${left}px;
      background: rgba(34, 197, 94, 0.95);
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      z-index: 2147483648;
      pointer-events: auto;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      max-width: ${flashWidth}px;
      animation: flashFadeInOut ${duration}ms ease-out forwards;
      transition: transform 0.2s, box-shadow 0.2s;
    `;
    
    flash.onclick = () => dismissFlash(flash);
    
    document.body.appendChild(flash);
    state.currentFlash = flash;

    if (!document.getElementById('flash-styles')) {
      const style = document.createElement('style');
      style.id = 'flash-styles';
      style.textContent = `
        @keyframes flashFadeInOut {
          0% { opacity: 0; transform: translateY(-5px); }
          10% { opacity: 1; transform: translateY(0); }
          85% { opacity: 1; transform: translateY(0); }
          100% { opacity: 0; transform: translateY(-5px); }
        }
        
        @media (prefers-reduced-motion: reduce) {
          .ai-replacement-flash {
            animation: flashFadeInOutSimple ${duration}ms ease-out forwards !important;
          }
          @keyframes flashFadeInOutSimple {
            0% { opacity: 0; }
            10% { opacity: 1; }
            85% { opacity: 1; }
            100% { opacity: 0; }
          }
        }
      `;
      document.head.appendChild(style);
    }

    state.flashAutoRemoveTimer = setTimeout(() => dismissFlash(flash), duration);
  }

  // ───────────────────────────────────────────────────────────────
  // STATUS INDICATOR
  // ───────────────────────────────────────────────────────────────

  function showIndicator(input, result) {
    const state = getState();
    const utils = getUtils();
    hideIndicator();
    const total = (result.corrections?.length || 0) + 
                  (result.rephrasing?.length || 0) + 
                  (result.vocabulary?.length || 0);
    if (total === 0) return;
    
    const ind = document.createElement('div');
    ind.id = 'ai-indicator';
    ind.className = 'ai-status-indicator';
    ind.textContent = total;
    
    const coords = utils.getCursorCoords(input);
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    ind.style.top = (coords.y + sy - 25) + 'px';
    ind.style.left = (coords.x + sx + 10) + 'px';
    
    ind.onclick = (e) => {
      e.stopPropagation();
      window.AI_WRITING_ASSISTANT.dashboard.displaySuggestions(state.currentResults, input);
    };
    
    document.body.appendChild(ind);
  }

  function hideIndicator() {
    const el = document.getElementById('ai-indicator');
    if (el) el.remove();
  }

  function hideSuggestions() {
    const state = getState();
    const el = document.getElementById('ai-writing-assistant-popup');
    if (el) el.remove();
    state.isDashboardOpen = false;
    hideIndicator();
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.notifications = {
    calculateFlashDuration,
    dismissFlash,
    showErrorToast,
    showReplacementFlash,
    showIndicator,
    hideIndicator,
    hideSuggestions
  };

})();
