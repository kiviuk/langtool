(function() {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  // CONSTANTS & STATE
  // ═══════════════════════════════════════════════════════════════════════════

  const processedInputs = new WeakSet();
  const debounceTimers = new WeakMap();
  const DEBOUNCE_DELAY = 800;
  const MIN_LENGTH = 10;
  const REFRESH_THRESHOLD = 50;

  let isDashboardOpen = false;
  let currentResults = null;
  let activeInput = null;
  let isChecking = false;
  let isDragging = false;
  let dragX = 0, dragY = 0;
  let savedDashboardPosition = null;
  let lastCheckedTextLength = 0;
  let currentFlash = null;
  let flashAutoRemoveTimer = null;

  // Rate-limit queue
  const requestQueue = [];
  let isProcessingQueue = false;

  // ═══════════════════════════════════════════════════════════════════════════
  // INITIALIZATION & EVENT LISTENERS
  // ═══════════════════════════════════════════════════════════════════════════

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    processAllInputs();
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
      if (shouldProcess) processAllInputs();
    });
    observer.observe(document.body, { 
      childList: true, 
      subtree: true,
      attributeFilter: ['contenteditable']
    });

    document.addEventListener('mouseup', (e) => {
      if (e.target.closest('#ai-writing-assistant-popup')) return;
      setTimeout(() => {
        const selection = window.getSelection();
        const selectedText = selection.toString().trim();
        if (selectedText.length > 2) {
          let targetInput = e.target;
          
          if (!isTextInput(targetInput)) {
            if (selection.anchorNode) {
              let node = selection.anchorNode.nodeType === Node.TEXT_NODE 
                ? selection.anchorNode.parentElement 
                : selection.anchorNode;
              
              while (node && !isTextInput(node)) {
                node = node.parentElement;
              }
              
              if (node && isTextInput(node)) {
                targetInput = node;
              }
            }
          }
          
          if (isTextInput(targetInput)) {
            activeInput = targetInput;
            requestCheck(selectedText, activeInput, true);
          }
        }
      }, 50);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (currentFlash) {
          dismissFlash(currentFlash);
        } else if (isDashboardOpen) {
          hideSuggestions();
        }
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const popup = document.getElementById('ai-writing-assistant-popup');
      if (!popup) return;
      popup.setAttribute('data-dragged', 'true');
      popup.style.left = (e.clientX - dragX) + 'px';
      popup.style.top = (e.clientY - dragY) + 'px';
      popup.style.bottom = 'auto';
      popup.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        const popup = document.getElementById('ai-writing-assistant-popup');
        if (popup) {
          const rect = popup.getBoundingClientRect();
          savedDashboardPosition = clampPosition(rect.top, rect.left, rect.width, rect.height);
          popup.style.top = savedDashboardPosition.top;
          popup.style.left = savedDashboardPosition.left;
        }
      }
      isDragging = false;
    });

    setInterval(pollForYouTubeInputs, 1500);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // INPUT DETECTION & PROCESSING
  // ═══════════════════════════════════════════════════════════════════════════

  function attachInputListener(input) {
    if (processedInputs.has(input)) return;
    processedInputs.add(input);
    input.addEventListener('input', () => {
      activeInput = input;
      if (debounceTimers.has(input)) clearTimeout(debounceTimers.get(input));
      const timer = setTimeout(() => handleTextInput(input), DEBOUNCE_DELAY);
      debounceTimers.set(input, timer);
    });
    input.addEventListener('blur', () => {
      setTimeout(() => { if (!isDashboardOpen) hideIndicator(); }, 200);
    });
  }

  function handleTextInput(input) {
    const text = getInputText(input);
    if (isDashboardOpen) {
      const delta = Math.abs(text.length - lastCheckedTextLength);
      if (delta > REFRESH_THRESHOLD) requestCheck(text, input);
      return;
    }
    if (text.length < MIN_LENGTH) { hideIndicator(); return; }
    requestCheck(text, input);
  }

  async function requestCheck(text, input, isForced = false) {
    // Add to queue
    requestQueue.push({ text, input, isForced });
    
    // Cancel outdated requests - keep only latest
    while (requestQueue.length > 1) {
      requestQueue.shift();
    }
    
    processQueue();
  }

  async function processQueue() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;
    
    while (requestQueue.length > 0) {
      const { text, input, isForced } = requestQueue.shift();
      await performRequest(text, input, isForced);
    }
    
    isProcessingQueue = false;
  }

  async function performRequest(text, input, isForced = false) {
    if (isChecking && !isForced) return;
    if (isForced && !isDashboardOpen) displaySuggestions({ corrections: [], rephrasing: [], vocabulary: [] }, input);
    
    isChecking = true;
    const container = document.getElementById('ai-writing-assistant-popup');
    if (container) {
      container.querySelector('.ai-main-wrapper').classList.add('ai-loading-state');
      const rb = container.querySelector('.ai-refresh-btn');
      if (rb) rb.innerHTML = '<div class="ai-loading-spinner"></div>';
    }

    try {
      const response = await browser.runtime.sendMessage({
        type: 'CHECK_TEXT', text: text, context: { paragraph: text, force: isForced }
      });
      if (response.success && response.result) {
        currentResults = response.result;
        lastCheckedTextLength = text.length;
        if (isDashboardOpen) renderDashboardContent(response.result, input);
        else showIndicator(input, response.result);
      } else if (response.error) {
        showError(response.error, input);
      }
    } catch (error) {
      showError(error.message || 'Connection error', input);
    } finally {
      isChecking = false;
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
      displaySuggestions({ corrections: [], rephrasing: [], vocabulary: [] }, input);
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

  // ═══════════════════════════════════════════════════════════════════════════
  // DASHBOARD UI - DISPLAY & RENDERING
  // ═══════════════════════════════════════════════════════════════════════════

  function displaySuggestions(result, input) {
    hideSuggestions();
    isDashboardOpen = true;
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
      isDragging = true;
      const rect = container.getBoundingClientRect();
      dragX = e.clientX - rect.left;
      dragY = e.clientY - rect.top;
      document.body.style.userSelect = 'none';
    };
    header.querySelector('.ai-refresh-btn').onclick = (e) => {
      e.stopPropagation();
      const targetInput = activeInput || input;
      requestCheck(getInputText(targetInput), targetInput, true);
    };
    header.querySelector('.ai-close-btn').onclick = (e) => {
      e.stopPropagation();
      hideSuggestions();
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

      const modelNames = {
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
        'qwen/qwen3-coder:free': 'Qwen3 Coder Free'
      };

      indicator.textContent = modelNames[currentModel] || currentModel;

      if (favorites.length === 0) {
        select.innerHTML = '<option value="">No favorites - select in settings</option>';
      } else {
        select.innerHTML = '';
        favorites.forEach(modelId => {
          const option = document.createElement('option');
          option.value = modelId;
          option.textContent = modelNames[modelId] || modelId;
          if (modelId === currentModel) option.selected = true;
          select.appendChild(option);
        });

        select.addEventListener('change', (e) => {
          const newModel = e.target.value;
          if (newModel) {
            browser.storage.local.set({ model: newModel });
            indicator.textContent = modelNames[newModel] || newModel;
            const targetInput = activeInput || input;
            requestCheck(getInputText(targetInput), targetInput, true);
          }
        });
      }
    });

    document.body.appendChild(container);

    positionDashboard(container, input);
    renderDashboardContent(result, input);
  }

  function renderDashboardContent(result, input) {
    const container = document.getElementById('ai-writing-assistant-popup');
    if (!container) return;
    const wrapper = container.querySelector('.ai-main-wrapper');
    wrapper.innerHTML = '';

    const leftCol = document.createElement('div');
    leftCol.className = 'ai-col-left';

    if (result.corrections?.length > 0) {
      const sec = createSection('Fixes');
      result.corrections.forEach(c => sec.appendChild(createCorrectionItem(c, input)));
      leftCol.appendChild(sec);
    }

    const isPerfectMessage = result.rephrasing?.length === 1 && result.rephrasing[0].original === 'perfect';

    if (result.rephrasing?.length > 0 && !isPerfectMessage) {
      const sec = createSection('Rephrase');
      result.rephrasing.forEach(r => sec.appendChild(createRephraseItem(r, input)));
      leftCol.appendChild(sec);
    }

    if (isPerfectMessage) {
      const sec = createSection('Rephrase');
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
      leftCol.querySelector('#force-check').onclick = () => requestCheck(getInputText(input), input, true);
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
        card.onclick = () => applyCorrection(input, item.word, item.synonym, card, 'vocabulary');
        rightCol.appendChild(card);
      });
    } else { rightCol.innerHTML += '<div class="empty-state">No synonyms.</div>'; }
    wrapper.appendChild(rightCol);
  }

  function createCorrectionItem(c, input) {
    const item = document.createElement('div');
    item.className = 'suggestion-item';
    item.innerHTML = `
      <div class="suggestion-header-container">
        <div class="suggestion-header"><span style="text-decoration:line-through;color:#94a3b8">${c.original}</span> <span style="color:#3b82f6">→</span> ${c.suggestion}</div>
        <span class="type-badge grammar">Fix</span>
      </div>
      ${c.explanation ? `<div class="explanation">${c.explanation}</div>` : ''}`;
    item.onclick = () => applyCorrection(input, c.original, c.suggestion, item);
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
      btn.onclick = (e) => { e.stopPropagation(); applyCorrection(input, r.original, r.alternatives[i], item); };
    });
    return item;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEXT REPLACEMENT LOGIC
  // ═══════════════════════════════════════════════════════════════════════════

  function applyCorrection(input, original, suggestion, el) {
    const text = getInputText(input);
    const clean = suggestion.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF])/g, '').trim();
    const cleanOriginal = original.trim();

    // Check if original text still exists
    if (!text.includes(cleanOriginal)) {
      showErrorToast(
        'Text was changed. Suggestion no longer applies.',
        input,
        {
          action: 'Refresh',
          onClick: () => requestCheck(getInputText(input), input, true)
        }
      );
      el.classList.add('removing');
      setTimeout(() => el.remove(), 200);
      return;
    }

    let replaced = false;

    // Priority 1: For input/textarea fields, use value-based replacement
    if (input.selectionStart !== undefined) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const selectedText = text.substring(start, end);

      // Check if user has text selected that matches
      if (selectedText.length > 0 && selectedText.includes(cleanOriginal)) {
        // Replace only the selected portion
        const newText = text.substring(0, start) + selectedText.replace(cleanOriginal, clean) + text.substring(end);
        input.value = newText;
        input.setSelectionRange(start, start + clean.length);
        replaced = true;
      } else {
        // Find first occurrence in entire text
        const idx = text.indexOf(cleanOriginal);
        if (idx !== -1) {
          const newText = text.substring(0, idx) + clean + text.substring(idx + cleanOriginal.length);
          input.value = newText;
          input.setSelectionRange(idx, idx + clean.length);
          replaced = true;
        }
      }
    }
    // Priority 2: For contenteditable, use text-based replacement
    else if (input.isContentEditable) {
      // Check if there's a selection within this contenteditable
      const sel = window.getSelection();
      const selectedText = sel.toString().trim();
      let idx = -1;
      
      if (selectedText.length > 0 && selectedText.includes(cleanOriginal) && 
          input.contains(sel.anchorNode)) {
        // User has selected text within this input - find where it is
        idx = text.indexOf(selectedText);
        if (idx !== -1) {
          const newSelectedText = selectedText.replace(cleanOriginal, clean);
          const newText = text.substring(0, idx) + newSelectedText + text.substring(idx + selectedText.length);
          input.textContent = newText;
          replaced = true;
        }
      } else {
        // No selection, find first occurrence
        idx = text.indexOf(cleanOriginal);
        if (idx !== -1) {
          const newText = text.substring(0, idx) + clean + text.substring(idx + cleanOriginal.length);
          input.textContent = newText;
          replaced = true;
        }
      }
      
      // Try to set cursor position
      if (replaced && idx !== -1) {
        try {
          const range = document.createRange();
          const textNode = input.firstChild || input.appendChild(document.createTextNode(''));
          range.setStart(textNode, idx);
          range.setEnd(textNode, idx + clean.length);
          sel.removeAllRanges();
          sel.addRange(range);
        } catch (e) {
          console.warn('Could not set selection after replacement:', e);
        }
      }
    }

    // Fallback: Replace first occurrence if nothing else worked
    if (!replaced) {
      const idx = text.indexOf(cleanOriginal);
      if (idx !== -1) {
        const newText = text.substring(0, idx) + clean + text.substring(idx + cleanOriginal.length);
        if (input.isContentEditable) {
          input.textContent = newText;
        } else {
          input.value = newText;
        }
        replaced = true;
      }
    }

    if (replaced) {
      input.dispatchEvent(new Event('input', { bubbles: true }));
      showReplacementFlash(input, clean, cleanOriginal);
    }

    el.classList.add('removing');
    setTimeout(() => {
      el.remove();
      if (document.querySelectorAll('.suggestion-item, .vocab-card').length === 0) renderDashboardContent({ corrections: [], rephrasing: [], vocabulary: [] }, input);
    }, 200);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // NOTIFICATIONS - FLASH, TOASTS & INDICATORS
  // ═══════════════════════════════════════════════════════════════════════════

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
    if (flashAutoRemoveTimer) {
      clearTimeout(flashAutoRemoveTimer);
      flashAutoRemoveTimer = null;
    }
    if (flash && flash.parentNode) {
      flash.remove();
    }
    if (currentFlash === flash) {
      currentFlash = null;
    }
  }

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

  function showReplacementFlash(input, replacementText, originalText = '') {
    if (currentFlash) {
      dismissFlash(currentFlash);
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
    currentFlash = flash;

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

    flashAutoRemoveTimer = setTimeout(() => dismissFlash(flash), duration);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // UTILITY FUNCTIONS - POSITIONING, COORDINATES, HELPERS
  // ═══════════════════════════════════════════════════════════════════════════

  function positionDashboard(popup, input) {
    const pw = 500, ph = 400;
    if (savedDashboardPosition) {
      const v = clampPosition(parseInt(savedDashboardPosition.top), parseInt(savedDashboardPosition.left), pw, ph);
      popup.style.top = v.top;
      popup.style.left = v.left;
      popup.setAttribute('data-dragged', 'true');
      return;
    }
    const coords = getCursorCoords(input);
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    let left = coords.x + sx - (pw / 2), top = coords.y + sy + coords.height + 15;
    if (left < 10) left = 10;
    if (left + pw > window.innerWidth - 10) left = window.innerWidth - pw - 10;
    if (window.innerHeight - (coords.y - window.scrollY) < ph + 50) top = coords.y + sy - ph - 30;
    popup.style.top = top + 'px';
    popup.style.left = left + 'px';
  }

  function getCursorCoords(input) {
    if (input.isContentEditable) {
      const sel = window.getSelection();
      if (sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        let rect = range.getBoundingClientRect();
        if (!rect || rect.width === 0 || rect.height === 0) {
          try {
            const t = document.createElement('span');
            t.textContent = '|';
            t.style.opacity = '0';
            range.insertNode(t);
            rect = t.getBoundingClientRect();
            t.remove();
            return { x: rect.right, y: rect.top, height: rect.height || 20 };
          } catch (e) {}
        }
        return { x: rect.right, y: rect.top, height: rect.height || 20 };
      }
    } else {
      const caret = getCaretCoordinates(input, input.selectionStart);
      const rect = input.getBoundingClientRect();
      return { x: rect.left + caret.left, y: rect.top + caret.top, height: caret.lineHeight || 20 };
    }
    const f = input.getBoundingClientRect();
    return { x: f.right, y: f.top, height: 20 };
  }

  function getCaretCoordinates(element, position) {
    const div = document.createElement('div');
    const style = window.getComputedStyle(element);
    div.style.position = 'absolute';
    div.style.visibility = 'hidden';
    div.style.whiteSpace = 'pre-wrap';
    div.style.wordWrap = 'break-word';
    const props = ['direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'lineHeight', 'fontFamily', 'textAlign', 'textTransform', 'textIndent', 'letterSpacing', 'wordSpacing'];
    props.forEach(p => { div.style[p] = style[p]; });
    div.textContent = element.value.substring(0, position);
    const span = document.createElement('span');
    span.textContent = element.value.substring(position) || '.';
    div.appendChild(span);
    document.body.appendChild(div);
    const res = { top: span.offsetTop + parseInt(style.borderTopWidth), left: span.offsetLeft + parseInt(style.borderLeftWidth), lineHeight: parseInt(style.lineHeight) };
    document.body.removeChild(div);
    return res;
  }

  function clampPosition(t, l, w, h) {
    let sl = Math.max(10, Math.min(l, window.innerWidth - w - 10));
    let st = Math.max(0, Math.min(t, window.innerHeight - 40));
    return { top: st + 'px', left: sl + 'px' };
  }

  function showIndicator(input, result) {
    hideIndicator();
    const total = (result.corrections?.length || 0) + (result.rephrasing?.length || 0) + (result.vocabulary?.length || 0);
    if (total === 0) return;
    const ind = document.createElement('div');
    ind.id = 'ai-indicator';
    ind.className = 'ai-status-indicator';
    ind.textContent = total;
    const coords = getCursorCoords(input);
    const sx = window.scrollX || document.documentElement.scrollLeft;
    const sy = window.scrollY || document.documentElement.scrollTop;
    ind.style.top = (coords.y + sy - 25) + 'px';
    ind.style.left = (coords.x + sx + 10) + 'px';
    ind.onclick = (e) => { e.stopPropagation(); displaySuggestions(currentResults, input); };
    document.body.appendChild(ind);
  }

  function hideIndicator() { const el = document.getElementById('ai-indicator'); if (el) el.remove(); }
  function hideSuggestions() { const el = document.getElementById('ai-writing-assistant-popup'); if (el) el.remove(); isDashboardOpen = false; hideIndicator(); }
  function isTextInput(el) { if (!el || el.nodeType !== 1) return false; const tn = el.tagName?.toLowerCase(); return (tn === 'input' && ['text', 'search', 'email', 'url'].includes(el.type)) || tn === 'textarea' || el.isContentEditable; }
  const YT_COMMENT_SELECTORS = [
    'ytd-comment-renderer',
    'ytd-comment-simplebox-renderer',
    '#contenteditable-root',
    '.comment-simplebox-renderer'
  ];

  function findAllTextInputs(root = document) {
    const inputs = [];
    root.querySelectorAll('input[type="text"], input[type="search"], textarea, [contenteditable="true"]').forEach(el => {
      if (!processedInputs.has(el)) inputs.push(el);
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
    YT_COMMENT_SELECTORS.forEach(sel => {
      document.querySelectorAll(sel).forEach(container => {
        let editable = container.querySelector('[contenteditable="true"]');
        if (!editable && container.shadowRoot) {
          editable = container.shadowRoot.querySelector('[contenteditable="true"]');
        }
        if (editable && !processedInputs.has(editable)) {
          attachInputListener(editable);
        }
      });
    });
  }

  function processAllInputs() {
    findAllTextInputs().forEach(attachInputListener);
    pollForYouTubeInputs();
  }
  function getInputText(i) { return i.isContentEditable ? (i.innerText || i.textContent || '') : (i.value || ''); }
  function createSection(t) { const s = document.createElement('div'); s.className = 'suggestion-section'; s.innerHTML = `<div class="section-title">${t}</div>`; return s; }
})();
