// Main entry point - initialization and global event listeners

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  // Use getters to access modules (they're loaded before main.js)
  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;
  const getInputDetection = () => window.AI_WRITING_ASSISTANT.inputDetection;
  const getRequestQueue = () => window.AI_WRITING_ASSISTANT.requestQueue;
  const getNotifications = () => window.AI_WRITING_ASSISTANT.notifications;
  const getUiDashboard = () => window.AI_WRITING_ASSISTANT.dashboard;

  // ───────────────────────────────────────────────────────────────
  // INITIALIZATION
  // ───────────────────────────────────────────────────────────────

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    console.log('[AI Writing Assistant] Initializing...');
    
    // Load keyboard shortcut from storage
    browser.storage.local.get('keyboardShortcut', (data) => {
      const state = getState();
      if (data.keyboardShortcut) {
        state.keyboardShortcut = data.keyboardShortcut;
        console.log('[AI Writing Assistant] Keyboard shortcut loaded:', data.keyboardShortcut.display);
      }
    });

    // Small delay to ensure all modules are fully loaded
    setTimeout(() => {
      const inputDetection = getInputDetection();
      const state = getState();
      const utils = getUtils();
      const requestQueue = getRequestQueue();
      const notifications = getNotifications();
       const dashboard = getUiDashboard();

      console.log('[AI Writing Assistant] Modules loaded:', {
        inputDetection: !!inputDetection,
        state: !!state,
        utils: !!utils,
        requestQueue: !!requestQueue,
        notifications: !!notifications,
        dashboard: !!dashboard
      });

      if (!inputDetection || !state || !utils || !requestQueue || !notifications || !dashboard) {
        console.error('[AI Writing Assistant] Some modules failed to load!');
        return;
      }

      setupInit(inputDetection, state, utils, requestQueue, notifications, dashboard);
    }, 100);
  }

  function setupInit(inputDetection, state, utils, requestQueue, notifications, dashboard) {
    inputDetection.processAllInputs();
    
    // MutationObserver for dynamic content
    const observer = new MutationObserver((mutations) => {
      let shouldProcess = false;
      for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (node.matches && (node.matches('input[type="text"], textarea, [contenteditable="true"]') ||
                  node.querySelector && node.querySelector('input[type="text"], textarea, [contenteditable="true"]'))) {
                shouldProcess = true;
                break;
              }
            }
          }
        }
        if (mutation.type === 'attributes' && mutation.attributeName === 'contenteditable') {
          shouldProcess = true;
        }
        if (shouldProcess) break;
      }
      if (shouldProcess) inputDetection.processAllInputs();
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributeFilter: ['contenteditable']
    });

    // Handle window resize to reposition dashboard (when open)
    window.addEventListener('resize', () => {
      const state = getState();
      if (state.isDashboardOpen && state.activeInput) {
        // Dashboard will reposition itself when resized
      }
    });

    // Selection-based checking - REMOVED (keyboard shortcut only)

    // Double-click handler for synonyms refresh (only when dashboard is open)
    document.addEventListener('dblclick', (e) => {
      const state = getState();
      const utils = getUtils();
      
      if (!state.isDashboardOpen) {
        // Dashboard is closed - do nothing on double-click
        return;
      }
      
      // Dashboard is open - handle double-click for synonyms refresh
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      
      if (selectedText.length > 0) {
        // Check if selection is within a text input
        let targetInput = e.target;
        
        if (!utils.isTextInput(targetInput)) {
          if (selection.anchorNode) {
            let node = selection.anchorNode.nodeType === Node.TEXT_NODE 
              ? selection.anchorNode.parentElement 
              : selection.anchorNode;
            
            while (node && !utils.isTextInput(node)) {
              node = node.parentElement;
            }
            
            if (node && utils.isTextInput(node)) {
              targetInput = node;
            }
          }
        }
        
        if (utils.isTextInput(targetInput) && targetInput === state.activeInput) {
          // Only refresh synonyms for the current text
          const currentText = utils.getInputText(targetInput);
          if (currentText.includes(selectedText)) {
            console.log('[AI Writing Assistant] Double-click detected, refreshing synonyms only');
            window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(selectedText, targetInput, true, true);
          }
        }
      }
    });

// ESC key handling and Shortcut Toggle
    document.addEventListener('keydown', (e) => {
      // 1. Handle Escape
      if (e.key === 'Escape') {
        if (state.currentFlash) {
          notifications.dismissFlash(state.currentFlash);
        } else if (state.isDashboardOpen) {
          notifications.hideSuggestions();
          state.isDashboardOpen = false;
        }
        return;
      }

      // 2. Handle Custom Keyboard Shortcut
      if (state.keyboardShortcut) {
        const sc = state.keyboardShortcut;
        
        // Simple and robust modifier matching
        const metaMatch = sc.modifiers.includes('meta') === e.metaKey;
        const ctrlMatch = sc.modifiers.includes('ctrl') === e.ctrlKey;
        const shiftMatch = sc.modifiers.includes('shift') === e.shiftKey;
        const altMatch = sc.modifiers.includes('alt') === e.altKey;

        // Check key (case insensitive)
        if (metaMatch && ctrlMatch && shiftMatch && altMatch && 
            e.key.toLowerCase() === sc.key.toLowerCase()) {
          
          e.preventDefault();
          e.stopPropagation();
          
          if (window.AI_WRITING_ASSISTANT.dashboard && window.AI_WRITING_ASSISTANT.dashboard.toggle) {
            console.log('[Shortcut] Dashboard toggle called');
            window.AI_WRITING_ASSISTANT.dashboard.toggle();
          }
        }
      }
    }, true); // Using true ensures we catch the event before the website does

    // Dashboard dragging
    document.addEventListener('mousemove', (e) => {
      if (!state.isDragging) return;
      const popup = document.getElementById('ai-writing-assistant-popup');
      if (!popup) return;
      popup.setAttribute('data-dragged', 'true');
      popup.style.left = (e.clientX - state.dragX) + 'px';
      popup.style.top = (e.clientY - state.dragY) + 'px';
      popup.style.bottom = 'auto';
      popup.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
      if (state.isDragging) {
        const popup = document.getElementById('ai-writing-assistant-popup');
        if (popup) {
          const rect = popup.getBoundingClientRect();
          state.savedDashboardPosition = utils.clampPosition(rect.top, rect.left, rect.width, rect.height);
          popup.style.top = state.savedDashboardPosition.top;
          popup.style.left = state.savedDashboardPosition.left;
        }
      }
      state.isDragging = false;
      document.body.style.userSelect = '';
    });

    if (location.hostname.includes('youtube.com') || location.hostname.includes('youtubekids.com')) {
      setInterval(inputDetection.pollForYouTubeInputs, 1500);
    }
  }

  function toggleDashboard() {
    const dashboard = getUiDashboard();
    if (dashboard.toggle) {
      dashboard.toggle();
    }
  }

})();
