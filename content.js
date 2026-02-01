(function() {
  'use strict';

  const processedInputs = new WeakSet();
  const debounceTimers = new WeakMap();
  const DEBOUNCE_DELAY = 800;
  const MIN_LENGTH = 10;

  let isDashboardOpen = false;
  let currentResults = null;
  let activeInput = null;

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

  function handleTextInput(input) {
    const text = getInputText(input);
    if (text.length < MIN_LENGTH) {
      hideSuggestions();
      hideIndicator();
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

      if (response.success && response.result) {
        currentResults = response.result;
        activeInput = input;

        if (isDashboardOpen) {
          renderDashboardContent(response.result, input);
        } else {
          showIndicator(input, response.result);
        }
      }
    } catch (error) {
      console.error('Error:', error);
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
      if (isDashboardOpen) {
        hideSuggestions();
      } else {
        displaySuggestions(currentResults, input);
      }
    };

    document.body.appendChild(indicator);
  }

  function positionIndicator(indicator, input) {
    const rect = input.getBoundingClientRect();
    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    
    indicator.style.top = (scrollY + rect.bottom - 12) + 'px';
    indicator.style.left = (scrollX + rect.right - 12) + 'px';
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
    header.className = 'ai-popup-header';
    header.innerHTML = `
      <span class="ai-header-title">Writing Intelligence</span>
      <button class="ai-close-btn" title="Close (ESC)">✕</button>
    `;
    header.querySelector('.ai-close-btn').onclick = (e) => {
      e.stopPropagation();
      hideSuggestions();
    };
    container.appendChild(header);

    const wrapper = document.createElement('div');
    wrapper.className = 'ai-main-wrapper';
    container.appendChild(wrapper);

    const rect = input.getBoundingClientRect();
    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    
    const popupHeight = 400;
    const popupWidth = 500;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    
    let top, left;

    if (spaceBelow < popupHeight && spaceAbove > spaceBelow) {
      top = scrollY + rect.top - popupHeight - 10;
      container.classList.add('position-above');
    } else {
      top = scrollY + rect.bottom + 10;
      container.classList.remove('position-above');
    }

    left = scrollX + rect.right - popupWidth;
    if (left < 10) left = 10;
    if (left + popupWidth > window.innerWidth) {
      left = window.innerWidth - popupWidth - 20;
    }

    container.style.top = top + 'px';
    container.style.left = left + 'px';

    document.body.appendChild(container);
    
    renderDashboardContent(result, input);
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

    if (result.corrections?.length === 0 && result.rephrasing?.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No issues found. Keep typing! ✨';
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
      
      if (section.querySelectorAll('.suggestion-item, .vocab-card').length === 0) {
        section.remove();
      }

      const remaining = document.querySelectorAll('.suggestion-item, .vocab-card');
      
      if (remaining.length === 0) {
        hideSuggestions();
        hideIndicator();
      } else {
        const indicator = document.getElementById('ai-indicator');
        if (indicator) {
          indicator.textContent = remaining.length > 99 ? '99+' : remaining.length;
        }
        const popup = document.getElementById('ai-writing-assistant-popup');
        if (popup && activeInput) {
          const rect = activeInput.getBoundingClientRect();
          const scrollX = window.scrollX || document.documentElement.scrollLeft;
          const scrollY = window.scrollY || document.documentElement.scrollTop;
          
          const popupHeight = 400;
          const popupWidth = 500;
          const spaceBelow = window.innerHeight - rect.bottom;
          const spaceAbove = rect.top;
          
          let top, left;

          if (spaceBelow < popupHeight && spaceAbove > spaceBelow) {
            top = scrollY + rect.top - popupHeight - 10;
            popup.classList.add('position-above');
          } else {
            top = scrollY + rect.bottom + 10;
            popup.classList.remove('position-above');
          }

          left = scrollX + rect.right - popupWidth;
          if (left < 10) left = 10;
          if (left + popupWidth > window.innerWidth) {
            left = window.innerWidth - popupWidth - 20;
          }

          popup.style.top = top + 'px';
          popup.style.left = left + 'px';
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
  }

})();
