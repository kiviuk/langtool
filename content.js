(function() {
  'use strict';

  const processedInputs = new WeakSet();
  const debounceTimers = new WeakMap();
  const DEBOUNCE_DELAY = 800;
  const MIN_LENGTH = 10;

  let isDashboardOpen = false;
  let currentResults = null;
  let activeInput = null;
  let isChecking = false;
  let isDragging = false;
  let dragX = 0, dragY = 0;
  let savedDashboardPosition = null;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    console.log('AI Writing Assistant: Initializing...');
    processAllInputs();

    const observer = new MutationObserver(() => {
      processAllInputs();
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isDashboardOpen) {
        hideSuggestions();
      }
    });

    document.addEventListener('mouseup', (e) => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      const target = e.target;
      
      if (selectedText.length >= MIN_LENGTH && isInTextInput(target)) {
        let input = target;
        while (input && !isTextInput(input)) {
          input = input.parentElement;
        }
        
        if (input) {
          requestCheck(selectedText, input);
        }
      }
    }, { capture: true });

    window.addEventListener('resize', () => {
      if (activeInput && currentResults) {
        showIndicator(activeInput, currentResults);
      }
    });

    window.addEventListener('scroll', () => {
      if (isDragging) return;
      if (isDashboardOpen && activeInput) {
        const popup = document.getElementById('ai-writing-assistant-popup');
        if (popup) {
          positionDashboard(popup, activeInput);
        }
      }
    }, { passive: true });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const popup = document.getElementById('ai-writing-assistant-popup');
      if (!popup) return;

      popup.classList.add('dragging');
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
          const safePos = clampPosition(rect.top, rect.left, rect.width, rect.height);
          popup.style.top = safePos.top;
          popup.style.left = safePos.left;
          savedDashboardPosition = safePos;
          popup.setAttribute('data-dragged', 'true');
        }
      }
      isDragging = false;
      document.body.style.userSelect = '';
    });
  }

  function isTextInput(element) {
    if (!element || element.nodeType !== Node.ELEMENT_NODE) return false;
    const tagName = element.tagName?.toLowerCase();
    const isInput = tagName === 'input' && 
      ['text', 'search', 'email', 'url'].includes(element.type);
    const isTextarea = tagName === 'textarea';
    const isContentEditable = element.isContentEditable;
    return isInput || isTextarea || isContentEditable;
  }

  function isInTextInput(element) {
    let current = element;
    while (current && current !== document.body) {
      if (isTextInput(current)) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  function processAllInputs() {
    const inputs = document.querySelectorAll('input[type="text"], input[type="search"], input[type="email"], input[type="url"], textarea, [contenteditable="true"]');
    inputs.forEach(attachInputListener);
  }

  function attachInputListener(input) {
    if (processedInputs.has(input)) return;
    processedInputs.add(input);

    input.addEventListener('input', () => {
      if (debounceTimers.has(input)) {
        clearTimeout(debounceTimers.get(input));
      }
      const timer = setTimeout(() => handleTextInput(input), DEBOUNCE_DELAY);
      debounceTimers.set(input, timer);
    });

    input.addEventListener('blur', () => {
      setTimeout(() => {
        if (!isDashboardOpen) {
          hideIndicator();
        }
      }, 200);
    });

    input.addEventListener('mouseup', (e) => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      
      if (selectedText.length >= MIN_LENGTH && isSelectionInInput(input, selection)) {
        requestCheck(selectedText, input);
      }
    }, { capture: true });

    input.addEventListener('dblclick', () => {
      const text = getInputText(input);
      if (text.length >= MIN_LENGTH) {
        requestCheck(text, input);
      }
    }, { capture: true });
  }

  function isSelectionInInput(input, selection) {
    if (selection.rangeCount === 0) return false;
    
    const range = selection.getRangeAt(0);
    let node = range.commonAncestorContainer;
    
    if (node.nodeType === Node.TEXT_NODE) {
      node = node.parentNode;
    }
    
    return input === node || input.contains(node);
  }

  function getInputText(input) {
    if (input.isContentEditable) {
      return input.innerText || input.textContent || '';
    }
    return input.value || '';
  }

  function stripEmojis(text) {
    return text.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF])/g, '').trim();
  }

  function handleTextInput(input) {
    if (isDashboardOpen) return;

    const text = getInputText(input);
    if (text.length < MIN_LENGTH) {
      hideIndicator();
      return;
    }
    requestCheck(text, input);
  }

  async function requestCheck(text, input, isForced = false) {
    if (isChecking && !isForced) return;
    
    isChecking = true;
    
    const container = document.getElementById('ai-writing-assistant-popup');
    if (container) {
      container.querySelector('.ai-main-wrapper').classList.add('ai-loading-state');
      const refreshBtn = container.querySelector('.ai-refresh-btn');
      if (refreshBtn) refreshBtn.innerHTML = '<div class="ai-loading-spinner"></div>';
    }

    try {
      const response = await browser.runtime.sendMessage({
        type: 'CHECK_TEXT',
        text: text,
        context: { paragraph: text },
        force: isForced
      });

      if (response.success && response.result) {
        currentResults = response.result;
        if (isDashboardOpen) {
          renderDashboardContent(response.result, input);
        } else {
          showIndicator(input, response.result);
        }
      }
    } catch (error) {
      console.error('Error:', error);
    } finally {
      isChecking = false;
      if (container) {
        container.querySelector('.ai-main-wrapper').classList.remove('ai-loading-state');
        const refreshBtn = container.querySelector('.ai-refresh-btn');
        if (refreshBtn) refreshBtn.innerHTML = '🔄';
      }
    }
  }

  function showIndicator(input, result) {
    hideIndicator();

    const totalIssues = (result.corrections?.length || 0) + 
                        (result.vocabulary?.length || 0) + 
                        (result.rephrasing?.length || 0);
    if (totalIssues === 0) return;

    const indicator = document.createElement('div');
    indicator.id = 'ai-indicator';
    indicator.className = 'ai-status-indicator has-errors';
    indicator.textContent = totalIssues > 99 ? '99+' : totalIssues;
    
    positionIndicator(indicator, input);
    
    indicator.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) {
        savedDashboardPosition = null;
        const popup = document.getElementById('ai-writing-assistant-popup');
        if (popup) {
          popup.setAttribute('data-dragged', 'false');
        }
        if (isDashboardOpen && activeInput) {
          positionDashboard(popup, activeInput);
        }
      } else if (isDashboardOpen) {
        hideSuggestions();
      } else {
        displaySuggestions(currentResults, input);
      }
    };

    indicator.ondblclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      savedDashboardPosition = null;
      const popup = document.getElementById('ai-writing-assistant-popup');
      if (popup) {
        popup.removeAttribute('data-dragged');
        positionDashboard(popup, input);
      }
    };

    document.body.appendChild(indicator);
  }

  function positionIndicator(indicator, input) {
    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    
    let x, y;

    if (input.isContentEditable) {
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        let rect = range.getBoundingClientRect();
        
        if (rect.width === 0) {
          const tempSpan = document.createElement('span');
          range.insertNode(tempSpan);
          rect = tempSpan.getBoundingClientRect();
          tempSpan.remove();
        }
        
        x = rect.right + scrollX;
        y = rect.top + scrollY;
      }
    } else {
      const caret = getCaretCoordinates(input, input.selectionStart);
      const rect = input.getBoundingClientRect();
      x = rect.left + caret.left + scrollX;
      y = rect.top + caret.top + scrollY;
    }

    if (x !== undefined && y !== undefined) {
      indicator.style.top = (y - 25) + 'px';
      indicator.style.left = (x + 10) + 'px';
    }
  }

  function getCaretCoordinates(element, position) {
    const properties = [
      'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'borderStyle', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize',
      'fontSizeAdjust', 'lineHeight', 'fontFamily', 'textAlign', 'textTransform',
      'textIndent', 'textDecoration', 'letterSpacing', 'wordSpacing'
    ];

    const div = document.createElement('div');
    div.style.position = 'absolute';
    div.style.visibility = 'hidden';
    div.style.whiteSpace = 'pre-wrap';
    div.style.wordWrap = 'break-word';
    document.body.appendChild(div);

    const style = window.getComputedStyle(element);
    properties.forEach(prop => { div.style[prop] = style[prop]; });

    div.textContent = element.value.substring(0, position);
    const span = document.createElement('span');
    span.textContent = element.value.substring(position) || '.';
    div.appendChild(span);

    const result = {
      top: span.offsetTop + parseInt(style.borderTopWidth),
      left: span.offsetLeft + parseInt(style.borderLeftWidth),
      lineHeight: parseInt(style.lineHeight)
    };
    document.body.removeChild(div);
    return result;
  }

  function hideIndicator() {
    const existing = document.getElementById('ai-indicator');
    if (existing) {
      existing.remove();
    }
  }

  function displaySuggestions(result, input) {
    const existing = document.getElementById('ai-writing-assistant-popup');
    if (existing) existing.remove();

    if (!result) return;

    isDashboardOpen = true;

    const container = createSuggestionContainer();
    container.classList.add('show');

    const header = document.createElement('div');
    header.className = 'ai-popup-header draggable-header';
    header.innerHTML = `
      <div style="display: flex; align-items: center; pointer-events: none;">
        <span class="ai-header-title">Writing Intelligence</span>
      </div>
      <div style="display: flex; align-items: center;">
        <button class="ai-refresh-btn" title="Manual Refresh">🔄</button>
        <button class="ai-close-btn" title="Close (ESC)">✕</button>
      </div>
    `;
    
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
      const text = getInputText(input);
      requestCheck(text, input, true);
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

  function clampPosition(top, left, width, height) {
    const margin = 20;
    const headerHeight = 40;
    
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let safeLeft = Math.max(50 - width, Math.min(left, viewportWidth - 50));
    let safeTop = Math.max(0, Math.min(top, viewportHeight - headerHeight));

    return {
      top: safeTop + 'px',
      left: safeLeft + 'px'
    };
  }

  function positionDashboard(popup, input) {
    const popupWidth = 500;
    const popupHeight = 400;

    if (savedDashboardPosition) {
      const validated = clampPosition(
        parseInt(savedDashboardPosition.top),
        parseInt(savedDashboardPosition.left),
        popupWidth,
        popupHeight
      );
      popup.style.top = validated.top;
      popup.style.left = validated.left;
      popup.setAttribute('data-dragged', 'true');
      return;
    }

    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    let anchorTop, anchorLeft, lineHeight;

    if (input.isContentEditable) {
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        let rect = range.getBoundingClientRect();
        if (rect.height === 0) {
          const temp = document.createElement('span');
          range.insertNode(temp);
          rect = temp.getBoundingClientRect();
          temp.remove();
        }
        anchorTop = rect.bottom + scrollY;
        anchorLeft = rect.left + scrollX;
        lineHeight = rect.height || 20;
      }
    } else {
      const caret = getCaretCoordinates(input, input.selectionStart);
      const rect = input.getBoundingClientRect();
      anchorTop = rect.top + caret.top + scrollY;
      anchorLeft = rect.left + caret.left + scrollX;
      lineHeight = caret.lineHeight || 20;
    }
    
    let left = anchorLeft - (popupWidth / 2);
    let top = anchorTop + 15;

    if (left < 10) left = 10;
    if (left + popupWidth > viewportWidth - 10) {
      left = viewportWidth - popupWidth - 10;
    }

    const spaceBelow = viewportHeight - (anchorTop - scrollY);
    if (spaceBelow < popupHeight + 50) {
      top = anchorTop - popupHeight - 30;
      popup.classList.add('position-above');
    } else {
      popup.classList.remove('position-above');
    }

    popup.style.top = top + 'px';
    popup.style.left = left + 'px';
  }

  function renderDashboardContent(result, input) {
    const container = document.getElementById('ai-writing-assistant-popup');
    if (!container) return;

    const wrapper = container.querySelector('.ai-main-wrapper');
    if (!wrapper) return;

    wrapper.innerHTML = '';

    const leftCol = document.createElement('div');
    leftCol.className = 'ai-col-left';

    if (result.corrections?.length > 0) {
      const section = createSection('Fixes');
      result.corrections.forEach(correction => {
        const item = createCorrectionItem(correction, input);
        section.appendChild(item);
      });
      leftCol.appendChild(section);
    }

    if (result.rephrasing?.length > 0) {
      const section = createSection('Rephrase');
      result.rephrasing.forEach(rephrase => {
        const item = createRephraseItem(rephrase, input);
        section.appendChild(item);
      });
      leftCol.appendChild(section);
    }

    if (result.corrections?.length === 0 && result.rephrasing?.length === 0 && result.vocabulary?.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <p>All clear! ✨</p>
        <button class="all-clear-refresh" id="manual-check-trigger">Check for new issues</button>
      `;
      leftCol.appendChild(empty);
      const trigger = empty.querySelector('#manual-check-trigger');
      if (trigger) {
        trigger.onclick = () => {
          requestCheck(getInputText(input), input, true);
        };
      }
    } else if (result.corrections?.length === 0 && result.rephrasing?.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No grammar issues found.';
      leftCol.appendChild(empty);
    }

    wrapper.appendChild(leftCol);

    const rightCol = document.createElement('div');
    rightCol.className = 'ai-col-right';

    const vocabTitle = document.createElement('div');
    vocabTitle.className = 'section-title';
    vocabTitle.textContent = 'Vocabulary Insights';
    rightCol.appendChild(vocabTitle);

    if (result.vocabulary?.length > 0) {
      result.vocabulary.forEach(item => {
        const vocabCard = document.createElement('div');
        vocabCard.className = 'vocab-card';
        vocabCard.title = item.context;
        vocabCard.innerHTML = `
          <div class="vocab-symbol">${item.symbol || '📖'}</div>
          <div class="vocab-info">
            <div class="vocab-original">${item.word}</div>
            <div class="vocab-synonym">Try: <strong>${item.synonym}</strong></div>
          </div>
        `;
        vocabCard.onclick = (e) => {
          e.stopPropagation();
          applyCorrection(input, item.word, item.synonym, vocabCard);
        };
        rightCol.appendChild(vocabCard);
      });
    } else {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No vocabulary suggestions yet.';
      rightCol.appendChild(empty);
    }

    wrapper.appendChild(rightCol);
  }

  function createSuggestionContainer() {
    const container = document.createElement('div');
    container.className = 'ai-writing-suggestions';
    container.id = 'ai-writing-assistant-popup';
    return container;
  }

  function createSection(title) {
    const section = document.createElement('div');
    section.className = 'suggestion-section';
    const heading = document.createElement('div');
    heading.className = 'section-title';
    heading.textContent = title;
    section.appendChild(heading);
    return section;
  }

  function createCorrectionItem(correction, input) {
    const item = document.createElement('div');
    item.className = 'suggestion-item correction-item';
    
    const header = document.createElement('div');
    header.className = 'suggestion-header';
    header.textContent = correction.original + ' → ' + correction.suggestion;
    item.appendChild(header);
    
    if (correction.explanation) {
      const explanation = document.createElement('div');
      explanation.className = 'explanation';
      explanation.textContent = correction.explanation;
      item.appendChild(explanation);
    }

    const type = document.createElement('span');
    type.className = 'type-badge ' + (correction.type || 'grammar');
    type.textContent = correction.type || 'grammar';
    item.appendChild(type);

    item.addEventListener('click', (e) => {
      e.stopPropagation();
      applyCorrection(input, correction.original, correction.suggestion, item);
    });

    return item;
  }

  function createRephraseItem(rephrase, input) {
    const item = document.createElement('div');
    item.className = 'suggestion-item rephrase-item';
    
    const original = document.createElement('div');
    original.className = 'original-text';
    original.textContent = 'Original: ' + rephrase.original;
    item.appendChild(original);
    
    if (rephrase.alternatives?.length > 0) {
      const alternativesList = document.createElement('ul');
      alternativesList.className = 'alternatives-list';
      rephrase.alternatives.forEach(alt => {
        const li = document.createElement('li');
        li.textContent = alt;
        li.addEventListener('click', (e) => {
          e.stopPropagation();
          applyCorrection(input, rephrase.original, alt, li);
        });
        alternativesList.appendChild(li);
      });
      item.appendChild(alternativesList);
    }

    return item;
  }

  function applyCorrection(input, original, suggestion, itemElement) {
    const text = getInputText(input);
    const cleanSuggestion = stripEmojis(suggestion);
    const newText = text.replace(original, cleanSuggestion);
    
    if (input.isContentEditable) {
      input.textContent = newText;
    } else {
      input.value = newText;
    }
    
    input.dispatchEvent(new Event('input', { bubbles: true }));

    itemElement.classList.add('removing');
    setTimeout(() => {
      itemElement.remove();
      
      const remaining = document.querySelectorAll('.suggestion-item, .vocab-card');
      
      if (remaining.length === 0) {
        const indicator = document.getElementById('ai-indicator');
        if (indicator) indicator.remove();
        renderDashboardContent({ corrections: [], vocabulary: [], rephrasing: [] }, input);
      } else {
        const indicator = document.getElementById('ai-indicator');
        if (indicator) {
          indicator.textContent = remaining.length > 99 ? '99+' : remaining.length;
        }
      }
    }, 200);
  }

  function hideSuggestions() {
    const existing = document.getElementById('ai-writing-assistant-popup');
    if (existing) {
      existing.remove();
    }
    isDashboardOpen = false;
    hideIndicator();
  }

})();
