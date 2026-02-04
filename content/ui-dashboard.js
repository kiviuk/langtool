// Dashboard UI - rendering and display

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;

  // ───────────────────────────────────────────────────────────────
  // MODEL NAMES - imported from shared/models.js via global namespace
  // ───────────────────────────────────────────────────────────────

  const MODEL_NAMES = window.AI_WRITING_ASSISTANT.models?.MODEL_NAMES || {};

  // ───────────────────────────────────────────────────────────────
  // DASHBOARD POSITIONING
  // ───────────────────────────────────────────────────────────────

  function positionDashboard(popup, input) {
    const state = getState();
    const utils = getUtils();
    const pw = 500, ph = 400;
    
    console.log('[Dashboard] positionDashboard() INPUT', {
      inputRect: input.getBoundingClientRect(),
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      savedPosition: state.savedDashboardPosition
    });
    
    // If user has dragged dashboard to a position, keep it there
    if (state.savedDashboardPosition) {
      const v = utils.clampPosition(
        parseInt(state.savedDashboardPosition.top),
        parseInt(state.savedDashboardPosition.left),
        pw,
        ph
      );
      popup.style.top = v.top;
      popup.style.left = v.left;
      popup.setAttribute('data-dragged', 'true');
      console.log('[Dashboard] Using saved position', v);
      return;
    }
    
    const inputRect = input.getBoundingClientRect();
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    
    // Calculate margin (10% of input size)
    const marginX = inputRect.width * 0.1;
    const marginY = inputRect.height * 0.1;
    
    // Simple positioning: place to right of input, clamp to viewport
    let left = inputRect.right + sx + marginX;
    let top = inputRect.top + sy + marginY;
    
    console.log('[Dashboard] Calculated position (before clamp)', { left, top });
    
    // If would overflow right, place on left instead
    if (left + pw > window.innerWidth - 20) {
      left = inputRect.left + sx - pw - marginX;
    }
    
    // Clamp to viewport edges
    const clamped = utils.clampPosition(top, left, pw, ph);
    
    console.log('[Dashboard] Final clamped position', { top: clamped.top, left: clamped.left });
    
    popup.style.top = clamped.top;
    popup.style.left = clamped.left;
  }

  // ───────────────────────────────────────────────────────────────
  // SUGGESTION ITEM CREATION
  // ───────────────────────────────────────────────────────────────

  function createCorrectionItem(c, input) {
    const item = document.createElement('div');
    item.className = 'suggestion-item';
    item.setAttribute('data-original', c.original);
    item.innerHTML = `
      <div class="suggestion-header-container">
        <div class="suggestion-header"><span style="text-decoration:line-through;color:#94a3b8">${c.original}</span> <span style="color:#3b82f6">→</span> ${c.suggestion}</div>
        <span class="type-badge grammar">Fix</span>
      </div>
      ${c.explanation ? `<div class="explanation">${c.explanation}</div>` : ''}`;

    item.onclick = () => window.AI_WRITING_ASSISTANT.replacement.applyCorrection(input, c.original, c.suggestion, item);
    return item;
  }

  function createRephraseItem(r, input) {
    const item = document.createElement('div');
    item.className = 'suggestion-item rephrase-card';
    const buttons = r.alternatives.map(alt => `<button class="rephrase-option-btn">${alt}</button>`).join('');
    item.innerHTML = `
      <div class="rephrase-original-label">Rewrite selection:</div>
      <div class="rephrase-original-text">"${r.original}"</div>
      <div class="rephrase-options-container">${buttons}</div>`;

    item.querySelectorAll('.rephrase-option-btn').forEach((btn, i) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        window.AI_WRITING_ASSISTANT.replacement.applyCorrection(input, r.original, r.alternatives[i], item);
      };
    });
    return item;
  }

  // ───────────────────────────────────────────────────────────────
  // DASHBOARD DISPLAY
  // ───────────────────────────────────────────────────────────────

  let monitoringInterval = null;

  function startMonitoring(input) {
    const state = getState();
    const utils = window.AI_WRITING_ASSISTANT.utils;
    const requestQueue = window.AI_WRITING_ASSISTANT.requestQueue;
    
    if (monitoringInterval) {
      clearInterval(monitoringInterval);
    }
    
    // Initial word count and fingerprint
    const initialText = utils.getInputText(input);
    state.lastWordCount = utils.countWords(initialText);
    state.lastCheckFingerprint = utils.getTextFingerprint(initialText);
    
    monitoringInterval = setInterval(() => {
      if (!state.isDashboardOpen || !state.activeInput) {
        clearInterval(monitoringInterval);
        monitoringInterval = null;
        return;
      }
      
      const currentText = utils.getInputText(state.activeInput);
      const currentWordCount = utils.countWords(currentText);
      const currentFingerprint = utils.getTextFingerprint(currentText);
      
      // Check if 5+ new words added
      if (currentWordCount >= state.lastWordCount + 5) {
        // Update word count and request new suggestions
        state.lastWordCount = currentWordCount;
        state.lastCheckFingerprint = currentFingerprint;
        requestQueue.requestCheck(currentText, state.activeInput, true);
      }
    }, 1000); // Check every second
  }

  function stopMonitoring() {
    if (monitoringInterval) {
      clearInterval(monitoringInterval);
      monitoringInterval = null;
    }
  }

function displaySuggestions(result, input) {
    const currentState = getState();
    const utils = getUtils();
    
    // First hide any existing suggestions
    window.AI_WRITING_ASSISTANT.notifications.hideSuggestions();
    
    // Then set state - must be AFTER hideSuggestions() since it removes DOM
    currentState.isDashboardOpen = true;
    
    // Start monitoring for word count changes
    startMonitoring(input);
    
    const container = document.createElement('div');
    container.className = 'ai-writing-suggestions show';
    container.id = 'ai-writing-assistant-popup';

    const header = document.createElement('div');
    header.className = 'ai-popup-header draggable-header';
    header.innerHTML = `
      <div style="pointer-events:none"><span class="ai-header-title">Writing Intelligence</span></div>
      <div style="display:flex; align-items:center;">
        <button class="ai-refresh-btn">🔄</button>
        <button class="ai-close-btn">✕</button>
      </div>`;
    
    header.onmousedown = (e) => {
      if (e.target.tagName === 'BUTTON') return;
      currentState.isDragging = true;
      const rect = container.getBoundingClientRect();
      currentState.dragX = e.clientX - rect.left;
      currentState.dragY = e.clientY - rect.top;
      document.body.style.userSelect = 'none';
    };
    
    header.querySelector('.ai-refresh-btn').onclick = (e) => {
      e.stopPropagation();
      const targetInput = currentState.activeInput || input;
      window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(
        utils.getInputText(targetInput),
        targetInput,
        true
      );
    };
    
    header.querySelector('.ai-close-btn').onclick = (e) => {
      e.stopPropagation();
      window.AI_WRITING_ASSISTANT.notifications.hideSuggestions();
      currentState.isDashboardOpen = false;
    };
    
    container.appendChild(header);

    const wrapper = document.createElement('div');
    wrapper.className = 'ai-main-wrapper';
    container.appendChild(wrapper);

    const modelSection = document.createElement('div');
    modelSection.className = 'ai-model-section';
    modelSection.innerHTML = `
      <div class="ai-model-indicator">Currently using: <span class="ai-current-model">Loading...</span></div>
      <div class="ai-model-dropdown-container">
        <select id="ai-popup-model-select" class="ai-popup-model-select">
          <option value="">Loading favorites...</option>
        </select>
      </div>
      <a href="#" class="ai-settings-link">More models in settings</a>
    `;
    container.appendChild(modelSection);
    
    // Add CSP-compliant event listener for settings link
    modelSection.querySelector('.ai-settings-link').addEventListener('click', (e) => {
      e.preventDefault();
      browser.runtime.sendMessage({type: 'OPEN_OPTIONS'});
    });

    browser.storage.local.get(['model', 'modelFavorites'], (res) => {
      const currentModel = res.model || 'google/gemini-2.0-flash-001';
      const favorites = res.modelFavorites || [];
      const select = modelSection.querySelector('#ai-popup-model-select');
      const indicator = modelSection.querySelector('.ai-current-model');

      indicator.textContent = MODEL_NAMES[currentModel] || currentModel;

      if (favorites.length === 0) {
        select.innerHTML = '<option value="">No favorites - select in settings</option>';
      } else {
        select.innerHTML = '';
        favorites.forEach(modelId => {
          const option = document.createElement('option');
          option.value = modelId;
          option.textContent = MODEL_NAMES[modelId] || modelId;
          if (modelId === currentModel) option.selected = true;
          select.appendChild(option);
        });

        select.addEventListener('change', (e) => {
          const newModel = e.target.value;
          if (newModel) {
            browser.storage.local.set({ model: newModel });
            indicator.textContent = MODEL_NAMES[newModel] || newModel;
            const targetInput = state.activeInput || input;
            window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(
              utils.getInputText(targetInput),
              targetInput,
              true
            );
          }
        });
      }
    });

    document.body.appendChild(container);

    positionDashboard(container, input);
    renderDashboardContent(result, input);
  }

  // ───────────────────────────────────────────────────────────────
  // DASHBOARD CONTENT RENDERING
  // ───────────────────────────────────────────────────────────────

function renderDashboardContent(result, input) {
    const utils = getUtils();
    const container = document.getElementById('ai-writing-assistant-popup');
    if (!container) return;
    const wrapper = container.querySelector('.ai-main-wrapper');
    
    if (!result) {
      wrapper.innerHTML = '<div class="empty-state"><p>Loading...</p></div>';
      return;
    }
    
    wrapper.innerHTML = '';
    
    const leftCol = document.createElement('div');
    leftCol.className = 'ai-col-left';

    if (result.corrections?.length > 0) {
      const sec = utils.createSection('Fixes');
      result.corrections.forEach(c => sec.appendChild(createCorrectionItem(c, input)));
      leftCol.appendChild(sec);
    }

    const isPerfectMessage = result.rephrasing?.length === 1 && result.rephrasing[0].original === 'perfect';

    if (result.rephrasing?.length > 0 && !isPerfectMessage) {
      const sec = utils.createSection('Rephrase');
      result.rephrasing.forEach(r => sec.appendChild(createRephraseItem(r, input)));
      leftCol.appendChild(sec);
    }

    if (isPerfectMessage) {
      const sec = utils.createSection('Rephrase');
      const item = document.createElement('div');
      item.className = 'suggestion-item rephrase-card';
      item.style.cursor = 'default';
      item.innerHTML = `
        <div class="rephrase-original-label">Assessment</div>
        <div class="rephrase-original-text">"${result.rephrasing[0].alternatives[0]}"</div>`;
      sec.appendChild(item);
      leftCol.appendChild(sec);
    }

    if (!result.corrections?.length && !result.rephrasing?.length) {
      leftCol.innerHTML = `<div class="empty-state"><p>All clear! ✨</p><button class="all-clear-refresh" id="force-check">Manual Refresh</button></div>`;
      leftCol.querySelector('#force-check').onclick = () => {
        window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(
          utils.getInputText(input),
          input,
          true
        );
      };
    }
    wrapper.appendChild(leftCol);

    const rightCol = document.createElement('div');
    rightCol.className = 'ai-col-right';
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
    
    wrapper.appendChild(rightCol);
  }

function toggle() {
    const stateBefore = getState();
    console.log('[Dashboard] toggle() START', { isDashboardOpen: stateBefore.isDashboardOpen, activeInput: stateBefore.activeInput?.tagName });
    
    const notifications = window.AI_WRITING_ASSISTANT.notifications;
    const utils = window.AI_WRITING_ASSISTANT.utils;
    
    if (stateBefore.isDashboardOpen) {
      console.log('[Dashboard] toggle() Closing dashboard');
      notifications.hideSuggestions();
      stateBefore.isDashboardOpen = false;
      return;
    }

console.log('[Dashboard] Opening dashboard');
    
    let input = stateBefore.activeInput;
    
    // Try multiple strategies to find a text input
    if (!input || !document.body.contains(input)) {
      // Strategy 1: Try focused element
      input = document.activeElement;
      if (input && utils.isTextInput(input)) {
        console.log('[Dashboard] Using focused element:', input.tagName);
      }
    }
    
    if (!input || !utils.isTextInput(input)) {
      // Strategy 2: Find first text area
      input = document.querySelector('textarea');
      if (input) {
        console.log('[Dashboard] Using first textarea');
      }
    }
    
    if (!input || !utils.isTextInput(input)) {
      // Strategy 3: Find first contenteditable
      input = document.querySelector('[contenteditable="true"]');
      if (input) {
        console.log('[Dashboard] Using first contenteditable');
      }
    }
    
    if (!input || !utils.isTextInput(input)) {
      console.log('[Dashboard] No valid text input found on page');
      notifications.showErrorToast('No text input found on this page. Please click in a text field first.');
      return;
    }

    stateBefore.activeInput = input;
    
    // Check for selected text
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    let text = utils.getInputText(input);
    
    if (selectedText.length > 0 && text.includes(selectedText)) {
      text = selectedText;
    }
    
    stateBefore.isDashboardOpen = true;
    
    // Simply open dashboard and request fresh check
    // Don't try to be smart about caching - it was causing issues
    displaySuggestions(null, input);
    window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(text, input, true);
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.dashboard = window.AI_WRITING_ASSISTANT.dashboard || {};

  Object.assign(window.AI_WRITING_ASSISTANT.dashboard, {
    displaySuggestions,
    renderDashboardContent,
    positionDashboard,
    createCorrectionItem,
    createRephraseItem,
    toggle
  });

  console.log('[Dashboard] ui-dashboard.js loaded, exported methods:', Object.keys(window.AI_WRITING_ASSISTANT.dashboard));
})();
