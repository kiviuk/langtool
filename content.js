(function() {
  'use strict';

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

  // Rate-limit queue
  const requestQueue = [];
  let isProcessingQueue = false;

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
        if (selectedText.length > 2 && !isDashboardOpen) {
          activeInput = isTextInput(e.target) ? e.target : document.body;
          requestCheck(selectedText, activeInput, true);
        }
      }, 10);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isDashboardOpen) hideSuggestions();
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
        card.innerHTML = `<div class="vocab-symbol">${item.symbol || '📖'}</div><div class="vocab-info"><div class="vocab-original">${item.word}</div><div class="vocab-synonym">Try: <strong>${item.synonym}</strong></div></div>`;
        card.onclick = () => applyCorrection(input, item.word, item.synonym, card);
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

  function applyCorrection(input, original, suggestion, el) {
    const text = getInputText(input);
    const clean = suggestion.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF])/g, '').trim();
    const cleanOriginal = original.trim();

    // Check if original text still exists
    if (!text.includes(cleanOriginal)) {
      el.classList.add('removing');
      setTimeout(() => el.remove(), 200);
      return;
    }

    let replaced = false;

    // Priority 1: Check if selection contains the original text
    const selection = window.getSelection();
    if (selection.rangeCount > 0 && selection.toString().includes(cleanOriginal)) {
      // Replace only the selected portion
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(clean));
      replaced = true;
    }
    // Priority 2: For input fields, replace at cursor position
    else if (input.selectionStart !== undefined) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const textBefore = text.substring(0, start);
      const textAfter = text.substring(end);
      const selectedText = text.substring(start, end);

      if (selectedText === cleanOriginal || selectedText.includes(cleanOriginal)) {
        const newText = text.substring(0, start) + clean + text.substring(end);
        input.value = newText;
        input.setSelectionRange(start, start + clean.length);
        replaced = true;
      } else {
        // Find nearest occurrence to cursor
        const idx = text.indexOf(cleanOriginal, start);
        if (idx !== -1) {
          const newText = text.substring(0, idx) + clean + text.substring(idx + cleanOriginal.length);
          input.value = newText;
          input.setSelectionRange(idx, idx + clean.length);
          replaced = true;
        }
      }
    }
    // Priority 3: For contenteditable, replace at cursor
    else if (input.isContentEditable) {
      const sel = window.getSelection();
      if (sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const container = range.startContainer;
        const offset = range.startOffset;

        if (container.nodeType === Node.TEXT_NODE) {
          const before = container.textContent.substring(0, offset);
          const after = container.textContent.substring(offset);
          if (before.endsWith(cleanOriginal) || after.startsWith(cleanOriginal)) {
            const beforeIdx = before.lastIndexOf(cleanOriginal);
            if (beforeIdx !== -1) {
              container.textContent = before.substring(0, beforeIdx) + clean + after;
              const newRange = document.createRange();
              newRange.setStart(container, beforeIdx);
              newRange.setEnd(container, beforeIdx + clean.length);
              sel.removeAllRanges();
              sel.addRange(newRange);
              replaced = true;
            }
          }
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
      showReplacementFlash(input, clean);
    }

    el.classList.add('removing');
    setTimeout(() => {
      el.remove();
      if (document.querySelectorAll('.suggestion-item, .vocab-card').length === 0) renderDashboardContent({ corrections: [], rephrasing: [], vocabulary: [] }, input);
    }, 200);
  }

  function showReplacementFlash(input, replacementText) {
    const flash = document.createElement('div');
    flash.className = 'ai-replacement-flash';
    flash.textContent = '✓ ' + replacementText;
    flash.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: rgba(34, 197, 94, 0.95);
      color: white;
      padding: 12px 24px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      z-index: 2147483648;
      pointer-events: none;
      animation: flashPopIn 0.3s ease-out forwards;
    `;
    document.body.appendChild(flash);

    // Add animation keyframes
    if (!document.getElementById('flash-styles')) {
      const style = document.createElement('style');
      style.id = 'flash-styles';
      style.textContent = `
        @keyframes flashPopIn {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
          50% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
        }
      `;
      document.head.appendChild(style);
    }

    setTimeout(() => flash.remove(), 800);
  }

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
