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
    const newText = text.replace(original, clean);
    if (input.isContentEditable) input.textContent = newText; else input.value = newText;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    el.classList.add('removing');
    setTimeout(() => {
      el.remove();
      if (document.querySelectorAll('.suggestion-item, .vocab-card').length === 0) renderDashboardContent({ corrections: [], rephrasing: [], vocabulary: [] }, input);
    }, 200);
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
        if (rect.width === 0) { const t = document.createElement('span'); range.insertNode(t); rect = t.getBoundingClientRect(); t.remove(); }
        return { x: rect.right, y: rect.top, height: rect.height || 20 };
      }
    } else {
      const caret = getCaretCoordinates(input, input.selectionStart);
      const rect = input.getBoundingClientRect();
      return { x: rect.left + caret.left, y: rect.top + caret.top, height: caret.lineHeight || 20 };
    }
    const f = input.getBoundingClientRect(); return { x: f.right, y: f.top, height: 20 };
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
  function processAllInputs() { document.querySelectorAll('input[type="text"], textarea, [contenteditable="true"]').forEach(attachInputListener); }
  function getInputText(i) { return i.isContentEditable ? (i.innerText || i.textContent || '') : (i.value || ''); }
  function createSection(t) { const s = document.createElement('div'); s.className = 'suggestion-section'; s.innerHTML = `<div class="section-title">${t}</div>`; return s; }
})();
