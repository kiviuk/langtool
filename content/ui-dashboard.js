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
      return;
    }
    
    const inputRect = input.getBoundingClientRect();
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    
    // Calculate margin (10% of input size)
    const marginX = inputRect.width * 0.1;
    const marginY = inputRect.height * 0.1;
    
    // Check available space on left vs right
    const spaceRight = window.innerWidth - (inputRect.right + sx);
    const spaceLeft = inputRect.left + sx;
    
    let left, top;
    
    if (spaceRight >= pw + marginX || spaceRight > spaceLeft) {
      // Place dashboard on the right side
      left = inputRect.right + sx + marginX;
    } else {
      // Place dashboard on the left side
      left = inputRect.left + sx - pw - marginX;
    }
    
    // Virtual boundary for large inputs
    const viewportHeight = window.innerHeight;
    const virtualTop = Math.max(inputRect.top, 0);
    const virtualBottom = Math.min(inputRect.bottom, viewportHeight);
    const virtualHeight = virtualBottom - virtualTop;
    
    // If input is taller than viewport, center in visible portion
    if (inputRect.height > viewportHeight) {
      top = virtualTop + sy + (virtualHeight / 2) - (ph / 2);
    } else {
      // Otherwise, position near top of input
      top = inputRect.top + sy;
    }
    
    // Apply margin to top position
    top += marginY;
    
    // Clamp to viewport edges
    const clamped = utils.clampPosition(top, left, pw, ph);
    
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
    
    item.onmouseenter = () => {
      document.querySelectorAll('.ai-squiggle-element').forEach(el => el.style.opacity = '0.1');
      const text = window.AI_WRITING_ASSISTANT.utils.getInputText(input);
      const index = text.indexOf(c.original);
      if (index !== -1) {
        window.AI_WRITING_ASSISTANT.notifications.showSquiggle(input, index, index + c.original.length, 'grammar highlight');
      }
    };
    
    item.onmouseleave = () => {
      document.querySelectorAll('.highlight').forEach(el => el.remove());
      document.querySelectorAll('.ai-squiggle-element').forEach(el => el.style.opacity = '1');
    };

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
    
    item.onmouseenter = () => {
      document.querySelectorAll('.ai-squiggle-element').forEach(el => el.style.opacity = '0.1');
      const text = window.AI_WRITING_ASSISTANT.utils.getInputText(input);
      const index = text.indexOf(r.original);
      if (index !== -1) {
        window.AI_WRITING_ASSISTANT.notifications.showSquiggle(input, index, index + r.original.length, 'style highlight');
      }
    };
    
    item.onmouseleave = () => {
      document.querySelectorAll('.highlight').forEach(el => el.remove());
      document.querySelectorAll('.ai-squiggle-element').forEach(el => el.style.opacity = '1');
    };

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
    const state = getState();
    const utils = getUtils();
    window.AI_WRITING_ASSISTANT.notifications.hideSuggestions();
    state.isDashboardOpen = true;
    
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
      state.isDragging = true;
      const rect = container.getBoundingClientRect();
      state.dragX = e.clientX - rect.left;
      state.dragY = e.clientY - rect.top;
      document.body.style.userSelect = 'none';
    };
    
    header.querySelector('.ai-refresh-btn').onclick = (e) => {
      e.stopPropagation();
      const targetInput = state.activeInput || input;
      window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(
        utils.getInputText(targetInput),
        targetInput,
        true
      );
    };
    
    header.querySelector('.ai-close-btn').onclick = (e) => {
      e.stopPropagation();
      window.AI_WRITING_ASSISTANT.notifications.hideSuggestions();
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
      <a href="#" class="ai-settings-link" onclick="browser.runtime.sendMessage({type:'OPEN_OPTIONS'}); return false;">More models in settings</a>
    `;
    container.appendChild(modelSection);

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
    const state = getState();
    const notifications = window.AI_WRITING_ASSISTANT.notifications;
    const utils = window.AI_WRITING_ASSISTANT.utils;

    if (state.isDashboardOpen) {
      notifications.hideSuggestions();
      return;
    }

    let input = state.activeInput;

    if (input && document.body.contains(input)) {
      // Valid last input exists. Use it regardless of current focus.
    } else {
      // Fallback: Check what currently has focus
      input = document.activeElement;

      // Last Resort: If no focus or focus is invalid, just find ANY text input on page
      if (!input || !utils.isTextInput(input)) {
        input = document.querySelector('textarea, [contenteditable="true"]');
      }
    }

    if (!input) {
      console.log('[Dashboard] Toggle: No input found.');
      notifications.showErrorToast('Please click inside a text box first.');
      return;
    }

    state.activeInput = input;

    // Check for selected text
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    let text = utils.getInputText(input);
    
    if (selectedText.length > 0 && text.includes(selectedText)) {
      // User has selected text - use it for the check
      text = selectedText;
    }

    if (text.length < state.MIN_LENGTH) {
      notifications.showErrorToast('Please type at least ' + state.MIN_LENGTH + ' characters first.');
      return;
    }

    const results = state.currentResults;
    if (results) {
      displaySuggestions(results, input);
    } else {
      displaySuggestions(null, input);
      window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(text, input, true);
    }
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.dashboard = {
    displaySuggestions,
    renderDashboardContent,
    positionDashboard,
    createCorrectionItem,
    createRephraseItem,
    toggle
  };

})();
