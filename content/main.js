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

    // Handle window resize to reposition squiggles/badge
    window.addEventListener('resize', () => {
      const state = getState();
      if (state.activeInput && state.currentResults) {
        window.AI_WRITING_ASSISTANT.notifications.showIndicator(state.activeInput, state.currentResults);
      }
    });

    // Selection-based checking
    document.addEventListener('mouseup', (e) => {
      if (e.target.closest('#ai-writing-assistant-popup')) return;
      setTimeout(() => {
        const selection = window.getSelection();
        const selectedText = selection.toString().trim();
        console.log('[AI Writing Assistant] Selection detected:', selectedText);
        if (selectedText.length > 2) {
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
          
          if (utils.isTextInput(targetInput)) {
            console.log('[AI Writing Assistant] Valid input found, triggering check');
            state.activeInput = targetInput;
            requestQueue.requestCheck(selectedText, targetInput, true);
          } else {
            console.log('[AI Writing Assistant] Not a text input, ignoring selection');
          }
        }
      }, 50);
    });

    // ESC key handling (flash first, then dashboard)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.currentFlash) {
          notifications.dismissFlash(state.currentFlash);
        } else if (state.isDashboardOpen) {
          notifications.hideSuggestions();
        }
      }

      // Custom keyboard shortcut toggle
      if (state.keyboardShortcut) {
        const shortcut = state.keyboardShortcut;
        const modifiers = shortcut.modifiers;

        const hasAllModifiers = modifiers.every(mod => {
          if (mod === 'meta') return e.metaKey;
          if (mod === 'ctrl') return e.ctrlKey;
          if (mod === 'shift') return e.shiftKey;
          if (mod === 'alt') return e.altKey;
          return false;
        });

        const hasOnlyRequiredModifiers = ['meta', 'ctrl', 'shift', 'alt'].every(mod => {
          if (modifiers.includes(mod)) {
            return true;
          }
          if (mod === 'meta' && !modifiers.includes('meta')) return !e.metaKey;
          if (mod === 'ctrl' && !modifiers.includes('ctrl')) return !e.ctrlKey;
          if (mod === 'shift' && !modifiers.includes('shift')) return !e.shiftKey;
          if (mod === 'alt' && !modifiers.includes('alt')) return !e.altKey;
          return true;
        });

        if (hasAllModifiers && e.key.toLowerCase() === shortcut.key) {
          e.preventDefault();
          e.stopPropagation();
          toggleDashboard();
        }
      }
    });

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
    const state = getState();
    const dashboard = getUiDashboard();
    const notifications = getNotifications();

    if (state.isDashboardOpen) {
      notifications.hideSuggestions();
    } else {
      if (dashboard.toggle) {
        dashboard.toggle();
      } else {
        console.log('[AI Writing Assistant] Toggle dashboard...');
        const popup = document.getElementById('ai-writing-assistant-popup');
        if (popup) {
          notifications.hideSuggestions();
        }
      }
    }
  }

})();
