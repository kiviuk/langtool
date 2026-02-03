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
    
    // Safety check - if input is no longer in DOM, stop
    if (!input || !input.parentNode) {
      hideIndicator();
      return;
    }
    
    hideIndicator();
    
    // Clear old squiggles
    hideSquiggles();
    
    const total = (result.corrections?.length || 0) + 
                  (result.rephrasing?.length || 0) + 
                  (result.vocabulary?.length || 0);
    if (total === 0) return;
    
    // Draw squiggles for each category with prioritized colors
    // 1. Red Squiggles (Corrections)
    const drawnRanges = [];
    
    if (result.corrections) {
      result.corrections.forEach(c => {
        const text = utils.getInputText(input);
        const index = text.indexOf(c.original);
        if (index !== -1) {
          showSquiggle(input, index, index + c.original.length, 'grammar');
          drawnRanges.push({ start: index, end: index + c.original.length });
        }
      });
    }

    // 2. Yellow Squiggles (Vocabulary/Clarity)
    if (result.vocabulary) {
      result.vocabulary.forEach(v => {
        const text = utils.getInputText(input);
        const index = text.indexOf(v.original);
        if (index !== -1) {
          // Check for overlap with already drawn (higher priority) squiggles
          const hasOverlap = drawnRanges.some(r => index < r.end && index + v.original.length > r.start);
          if (!hasOverlap) {
            showSquiggle(input, index, index + v.original.length, 'clarity');
            drawnRanges.push({ start: index, end: index + v.original.length });
          }
        }
      });
    }

    // 3. Green Squiggles (Rephrasing/Style)
    if (result.rephrasing) {
      result.rephrasing.forEach(r => {
        const text = utils.getInputText(input);
        const index = text.indexOf(r.original);
        if (index !== -1) {
          const hasOverlap = drawnRanges.some(range => index < range.end && index + r.original.length > range.start);
          if (!hasOverlap) {
            showSquiggle(input, index, index + r.original.length, 'style');
          }
        }
      });
    }

    // Interaction Layer for Squiggles
    createSquiggleInteractionLayer(input, result);
    // Sync squiggles on scroll
    const syncHandler = () => {
      if (input && input.parentNode && state.activeInput === input && state.currentResults === result) {
        hideSquiggles();
        hideIndicator();
        showIndicator(input, result);
      }
    };
    
    // Store scroll handler for cleanup
    state.scrollHandler = syncHandler;
    input.addEventListener('scroll', syncHandler);
  }

  function showSquiggle(input, start, end, type) {
    const utils = getUtils();
    const rects = utils.getRangeCoords(input, start, end);
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    
    // Colors: Red (#ef4444), Yellow (#f59e0b), Green (#22c55e)
    let strokeColor = '%23ef4444'; // Red
    if (type === 'clarity') strokeColor = '%23f59e0b'; // Yellow
    if (type === 'style') strokeColor = '%2322c55e'; // Green

    rects.forEach(rect => {
      const squiggle = document.createElement('div');
      squiggle.className = 'ai-squiggle-element ' + type;
      squiggle.style.cssText = `
        position: absolute;
        top: ${rect.y + sy + rect.height - 1}px;
        left: ${rect.x + sx}px;
        width: ${rect.width}px;
        height: 6px;
        pointer-events: none;
        z-index: 2147483647;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='3' viewBox='0 0 6 3'%3E%3Cpath d='M0 2.5c.75 0 1.5-.5 1.5-1.5s.75-1 1.5-1 1.5.5 1.5 1.5.75 1.5 1.5 1.5' fill='none' stroke='${strokeColor}' stroke-width='1'/%3E%3C/svg%3E");
        background-repeat: repeat-x;
        background-position: bottom;
        transition: opacity 0.2s;
        visibility: visible !important;
        display: block !important;
      `;
      if (type.includes('highlight')) {
        squiggle.style.height = '8px';
        squiggle.style.borderBottom = '2px solid rgba(255,255,255,0.5)';
        squiggle.style.boxShadow = '0 1px 3px rgba(0,0,0,0.2)';
      }
      document.body.appendChild(squiggle);
    });
  }

  function hideSquiggles() {
    document.querySelectorAll('.ai-squiggle-element').forEach(el => el.remove());
  }

  function hideIndicator() {
    hideSquiggles();
    const layer = document.getElementById('ai-squiggle-interaction-layer');
    if (layer) layer.remove();
    
    // Remove scroll listener
    const state = getState();
    if (state.activeInput && state.scrollHandler) {
      state.activeInput.removeEventListener('scroll', state.scrollHandler);
      state.scrollHandler = null;
    }
    
    // Fallback: forcefully remove old indicator if it exists due to cache issues
    const oldIndicator = document.getElementById('ai-indicator');
    if (oldIndicator) {
      console.warn('[AI Notifications] Found and removed legacy indicator (cache issue detected)');
      oldIndicator.remove();
    }
  }

  function createSquiggleInteractionLayer(input, result) {
    const layer = document.createElement('div');
    layer.id = 'ai-squiggle-interaction-layer';
    const inputRect = input.getBoundingClientRect();
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    
    layer.style.cssText = `
      position: absolute;
      top: ${inputRect.top + sy}px;
      left: ${inputRect.left + sx}px;
      width: ${inputRect.width}px;
      height: ${inputRect.height}px;
      pointer-events: none;
      z-index: 2147483646;
    `;

    const allSuggestions = [
      ...(result.corrections || []).map(c => ({ ...c, type: 'grammar' })),
      ...(result.vocabulary || []).map(v => ({ ...v, type: 'clarity' })),
      ...(result.rephrasing || []).map(r => ({ ...r, type: 'style' }))
    ];

    allSuggestions.forEach(s => {
      const text = getUtils().getInputText(input);
      const index = text.indexOf(s.original);
      if (index !== -1) {
        const rects = getUtils().getRangeCoords(input, index, index + s.original.length);
        rects.forEach(rect => {
          const hotzone = document.createElement('div');
          hotzone.style.cssText = `
            position: absolute;
            top: ${rect.y - inputRect.top}px;
            left: ${rect.x - inputRect.left}px;
            width: ${rect.width}px;
            height: ${rect.height}px;
            pointer-events: auto;
            cursor: pointer;
          `;
          hotzone.onclick = (e) => {
            e.stopPropagation();
            window.AI_WRITING_ASSISTANT.dashboard.displaySuggestions(result, input);
          };
          layer.appendChild(hotzone);
        });
      }
    });

    document.body.appendChild(layer);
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
    hideSquiggles,
    hideIndicator,
    hideSuggestions
  };

})();
