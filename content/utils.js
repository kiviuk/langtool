// Utility functions - positioning, coordinates, helpers
// This file would be loaded BEFORE main content.js in manifest.json

// Note: Uses global window.AI_WRITING_ASSISTANT namespace to avoid conflicts
window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  // ───────────────────────────────────────────────────────────────
  // TEXT HELPERS
  // ───────────────────────────────────────────────────────────────

  function getInputText(input) {
    return input.isContentEditable 
      ? (input.innerText || input.textContent || '') 
      : (input.value || '');
  }

  function isTextInput(el) {
    if (!el || el.nodeType !== 1) return false;
    const tn = el.tagName?.toLowerCase();
    return (tn === 'input' && ['text', 'search', 'email', 'url'].includes(el.type)) || 
           tn === 'textarea' || 
           el.isContentEditable;
  }

  // ───────────────────────────────────────────────────────────────
  // POSITIONING & COORDINATES
  // ───────────────────────────────────────────────────────────────

  function clampPosition(t, l, w, h) {
    const sl = Math.max(10, Math.min(l, window.innerWidth - w - 10));
    const st = Math.max(0, Math.min(t, window.innerHeight - 40));
    return { top: st + 'px', left: sl + 'px' };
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
    
    const props = [
      'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'lineHeight',
      'fontFamily', 'textAlign', 'textTransform', 'textIndent', 'letterSpacing', 'wordSpacing'
    ];
    
    props.forEach(p => { div.style[p] = style[p]; });
    div.textContent = element.value.substring(0, position);
    
    const span = document.createElement('span');
    span.textContent = element.value.substring(position) || '.';
    div.appendChild(span);
    document.body.appendChild(div);
    
    const res = {
      top: span.offsetTop + parseInt(style.borderTopWidth),
      left: span.offsetLeft + parseInt(style.borderLeftWidth),
      lineHeight: parseInt(style.lineHeight)
    };
    
    document.body.removeChild(div);
    return res;
  }

  // ───────────────────────────────────────────────────────────────
  // DOM HELPERS
  // ───────────────────────────────────────────────────────────────

  function createSection(title) {
    const s = document.createElement('div');
    s.className = 'suggestion-section';
    s.innerHTML = `<div class="section-title">${title}</div>`;
    return s;
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS (via global namespace)
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.utils = {
    getInputText,
    isTextInput,
    clampPosition,
    getCursorCoords,
    getCaretCoordinates,
    createSection
  };

})();
