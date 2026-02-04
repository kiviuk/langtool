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

  function getRangeCoords(input, start, end) {
    if (input.isContentEditable) {
      const range = document.createRange();
      try {
        const textNodes = [];
        const walk = document.createTreeWalker(input, NodeFilter.SHOW_TEXT, null, false);
        let node;
        while(node = walk.nextNode()) textNodes.push(node);

        let currentOffset = 0;
        let startNode, startOffset, endNode, endOffset;

        for (const node of textNodes) {
          const len = node.textContent.length;
          if (!startNode && currentOffset + len >= start) {
            startNode = node;
            startOffset = start - currentOffset;
          }
          if (!endNode && currentOffset + len >= end) {
            endNode = node;
            endOffset = end - currentOffset;
            break;
          }
          currentOffset += len;
        }

        if (startNode && endNode) {
          range.setStart(startNode, startOffset);
          range.setEnd(endNode, endOffset);
          const rects = range.getClientRects();
          return Array.from(rects).map(rect => ({
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height
          }));
        }
      } catch (e) {
        console.error('[Utils] Error getting contenteditable range rects:', e);
      }
    } else {
      // Robust Mirror Div Technique for Textareas
      return getMirrorRects(input, start, end);
    }
    return [];
  }

  function getMirrorRects(input, start, end) {
    const style = window.getComputedStyle(input);
    const div = document.createElement('div');
    
    // Copy essential styles
    const props = [
      'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
      'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'lineHeight',
      'fontFamily', 'textAlign', 'textTransform', 'textIndent', 'letterSpacing', 'wordSpacing',
      'whiteSpace', 'wordWrap', 'wordBreak'
    ];
    
    div.style.position = 'absolute';
    div.style.visibility = 'hidden';
    div.style.left = '-9999px';
    div.style.top = '0';
    props.forEach(p => { div.style[p] = style[p]; });
    
    // Standardize text content for mirroring
    const text = input.value;
    div.textContent = text.substring(0, start);
    
    const span = document.createElement('span');
    span.textContent = text.substring(start, end);
    div.appendChild(span);
    
    document.body.appendChild(div);
    
    // Get coordinates relative to the div
    const inputRect = input.getBoundingClientRect();
    const rects = span.getClientRects();
    
    const results = Array.from(rects).map(r => {
      // Adjust for scroll position of the actual textarea
      return {
        x: inputRect.left + r.left - div.scrollLeft, 
        y: inputRect.top + r.top - input.scrollTop,
        width: r.width,
        height: r.height || parseInt(style.lineHeight)
      };
    });
    
    document.body.removeChild(div);
    return results;
  }

  // ───────────────────────────────────────────────────────────────
  // TEXT UTILITIES
  // ───────────────────────────────────────────────────────────────

  function countWords(text) {
    return text.split(/\s+/).filter(w => w.length > 2).length;
  }

  function getTextFingerprint(text) {
    // Simple fingerprint: length + first 50 chars + last 50 chars
    const start = text.slice(0, 50);
    const end = text.slice(-50);
    return `${text.length}:${start}:${end}`;
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS (via global namespace)
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.utils = {
    getInputText,
    isTextInput,
    clampPosition,
    getCursorCoords,
    getRangeCoords,
    getCaretCoordinates,
    createSection,
    countWords,
    getTextFingerprint
  };

})();
