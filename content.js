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

    // Check selected text immediately on mouseup
    input.addEventListener('mouseup', () => {
      const selectedText = getSelectedText(input);
      if (selectedText.length >= MIN_LENGTH) {
        requestCheck(selectedText, input);
      }
    });

    // Check entire text on double-click
    input.addEventListener('dblclick', () => {
      const text = getInputText(input);
      if (text.length >= MIN_LENGTH) {
        requestCheck(text, input);
      }
    });
  }

  function getSelectedText(input) {
    if (input.isContentEditable) {
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        return selection.toString().trim();
      }
    }
    return input.value.substring(input.selectionStart || 0, input.selectionEnd || input.value.length).trim();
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

    if (!result || (!result.corrections?.length && !result.rephrasing?.length)) {
      return;
    }

    const container = createSuggestionContainer();
    
    if (result.corrections?.length > 0) {
      const correctionsSection = createSection('Corrections');
      result.corrections.forEach(correction => {
        const item = createCorrectionItem(correction, input);
        correctionsSection.appendChild(item);
      });
      container.appendChild(correctionsSection);
    }

    if (result.rephrasing?.length > 0) {
      const rephraseSection = createSection('Rephrasing Suggestions');
      result.rephrasing.forEach(rephrase => {
        const item = createRephraseItem(rephrase, input);
        rephraseSection.appendChild(item);
      });
      container.appendChild(rephraseSection);
    }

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

    item.addEventListener('click', () => {
      applyCorrection(input, correction.original, correction.suggestion);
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
        li.addEventListener('click', () => {
          applyCorrection(input, rephrase.original, alt);
        });
        alternativesList.appendChild(li);
      });
      item.appendChild(alternativesList);
    }

    return item;
  }

  function applyCorrection(input, original, suggestion) {
    const text = getInputText(input);
    const newText = text.replace(original, suggestion);
    
    if (input.isContentEditable) {
      input.textContent = newText;
    } else {
      input.value = newText;
    }
    
    input.dispatchEvent(new Event('input', { bubbles: true }));
    hideSuggestions();
  }

  function positionContainer(container, input) {
    const rect = input.getBoundingClientRect();
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
    
    let top, left;
    
    if (input.isContentEditable) {
      top = rect.bottom + scrollTop + 5;
      left = rect.left + scrollLeft;
    } else {
      top = rect.bottom + scrollTop + 5;
      left = rect.left + scrollLeft;
    }
    
    container.style.top = top + 'px';
    container.style.left = left + 'px';
    container.style.maxWidth = (rect.width + 100) + 'px';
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
