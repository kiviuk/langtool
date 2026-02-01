(function() {
  'use strict';

  const processedInputs = new WeakSet();
  const debounceTimers = new WeakMap();
  const DEBOUNCE_DELAY = 800;
  const MIN_LENGTH = 10;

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
      setTimeout(() => hideSuggestions(), 200);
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

  function getSelectedText() {
    return window.getSelection().toString().trim();
  }

  function getInputText(input) {
    if (input.isContentEditable) {
      return input.innerText || input.textContent || '';
    }
    return input.value || '';
  }

  function handleTextInput(input) {
    const text = getInputText(input);
    if (text.length < MIN_LENGTH) {
      hideSuggestions();
      return;
    }
    requestCheck(text, input);
  }

  async function requestCheck(text, input) {
    try {
      const response = await browser.runtime.sendMessage({
        type: 'CHECK_TEXT',
        text: text,
        context: { paragraph: text }
      });

      if (response.success) {
        displaySuggestions(response.result, input);
      } else {
        console.error('Check failed:', response.error);
      }
    } catch (error) {
      console.error('Error requesting check:', error);
    }
  }

  function displaySuggestions(result, input) {
    hideSuggestions();

    if (!result || (!result.corrections?.length && !result.rephrasing?.length && !result.vocabulary?.length)) {
      return;
    }

    const container = createSuggestionContainer();

    const header = document.createElement('div');
    header.className = 'ai-popup-header';
    header.innerHTML = `
      <span class="ai-header-title">AI Writing Assistant</span>
      <button class="ai-close-btn" title="Close">✕</button>
    `;
    header.querySelector('.ai-close-btn').onclick = (e) => {
      e.stopPropagation();
      hideSuggestions();
    };
    container.appendChild(header);

    const mainWrapper = document.createElement('div');
    mainWrapper.className = 'ai-main-wrapper';

    // --- LEFT COLUMN: Corrections & Rephrasing ---
    const leftCol = document.createElement('div');
    leftCol.className = 'ai-col-left';

    if (result.corrections?.length > 0) {
      const correctionsSection = createSection('Fixes');
      result.corrections.forEach(correction => {
        const item = createCorrectionItem(correction, input);
        correctionsSection.appendChild(item);
      });
      leftCol.appendChild(correctionsSection);
    }

    if (result.rephrasing?.length > 0) {
      const rephraseSection = createSection('Rephrase');
      result.rephrasing.forEach(rephrase => {
        const item = createRephraseItem(rephrase, input);
        rephraseSection.appendChild(item);
      });
      leftCol.appendChild(rephraseSection);
    }
    mainWrapper.appendChild(leftCol);

    // --- RIGHT COLUMN: Vocabulary & Symbols ---
    if (result.vocabulary?.length > 0) {
      const rightCol = document.createElement('div');
      rightCol.className = 'ai-col-right';
      
      const vocabTitle = document.createElement('div');
      vocabTitle.className = 'section-title';
      vocabTitle.textContent = 'Insights';
      rightCol.appendChild(vocabTitle);

      result.vocabulary.forEach(item => {
        const vocabCard = document.createElement('div');
        vocabCard.className = 'vocab-card';
        vocabCard.title = item.context;
        vocabCard.innerHTML = `
          <div class="vocab-symbol">${item.symbol}</div>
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
      mainWrapper.appendChild(rightCol);
    }

    container.appendChild(mainWrapper);
    positionContainer(container, input);
    document.body.appendChild(container);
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
    const newText = text.replace(original, suggestion);
    
    if (input.isContentEditable) {
      input.textContent = newText;
    } else {
      input.value = newText;
    }
    
    input.dispatchEvent(new Event('input', { bubbles: true }));

    itemElement.classList.add('removing');
    setTimeout(() => {
      const section = itemElement.parentElement;
      itemElement.remove();
      
      if (section.querySelectorAll('.suggestion-item').length === 0) {
        section.remove();
      }

      const remaining = document.querySelectorAll('.suggestion-item');
      if (remaining.length === 0) {
        hideSuggestions();
      } else {
        const popup = document.getElementById('ai-writing-assistant-popup');
        positionContainer(popup, input);
      }
    }, 200);
  }

  function positionContainer(container, input) {
    const rect = input.getBoundingClientRect();
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

    let top, left;

    if (input.isContentEditable) {
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const rangeRect = range.getBoundingClientRect();
        top = rangeRect.bottom + scrollTop;
        left = rangeRect.left + scrollLeft;
      } else {
        top = rect.bottom + scrollTop + 5;
        left = rect.left + scrollLeft;
      }
    } else {
      const coords = getCaretCoordinates(input, input.selectionStart);
      top = rect.top + coords.top + scrollTop + 20;
      left = rect.left + coords.left + scrollLeft;
    }

    container.style.maxWidth = (rect.width + 100) + 'px';
    
    const popupHeight = 250;
    const spaceBelow = window.innerHeight - (top - scrollTop);
    
    if (spaceBelow < popupHeight && (top - scrollTop) > popupHeight) {
      top = top - popupHeight - 30; 
      container.classList.add('position-above');
    } else {
      container.classList.remove('position-above');
    }
    
    const padding = 20;
    if (left + 450 > window.innerWidth) {
      left = window.innerWidth - 470;
    }
    left = Math.max(padding, left);
    
    container.style.top = top + 'px';
    container.style.left = left + 'px';
  }

  function getCaretCoordinates(element, position) {
    const properties = [
      'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'borderStyle', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize',
      'fontSizeAdjust', 'lineHeight', 'fontFamily', 'textAlign', 'textTransform',
      'textIndent', 'textDecoration', 'letterSpacing', 'wordSpacing', 'tabSize', 'MozTabSize'
    ];

    const div = document.createElement('div');
    div.id = 'input-textarea-caret-position-mirror-div';
    document.body.appendChild(div);

    const style = div.style;
    const computed = window.getComputedStyle(element);

    style.whiteSpace = 'pre-wrap';
    style.wordWrap = 'break-word';
    style.position = 'absolute';
    style.visibility = 'hidden';

    properties.forEach(prop => {
      style[prop] = computed[prop];
    });

    div.textContent = element.value.substring(0, position);
    
    const span = document.createElement('span');
    span.textContent = element.value.substring(position) || '.';
    div.appendChild(span);

    const coordinates = {
      top: span.offsetTop + parseInt(computed['borderTopWidth']),
      left: span.offsetLeft + parseInt(computed['borderLeftWidth']),
      lineHeight: parseInt(computed['lineHeight'])
    };

    document.body.removeChild(div);
    return coordinates;
  }

  function hideSuggestions() {
    const existing = document.getElementById('ai-writing-assistant-popup');
    if (existing) {
      existing.remove();
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

})();
