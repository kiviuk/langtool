// Text replacement logic

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getUtils = () => window.AI_WRITING_ASSISTANT.utils;
  const getNotifications = () => window.AI_WRITING_ASSISTANT.notifications;
  const getErrorHandler = () => window.AI_WRITING_ASSISTANT.errorHandler;

  // ───────────────────────────────────────────────────────────────
  // TEXT REPLACEMENT
  // ───────────────────────────────────────────────────────────────

  function applyCorrection(input, original, suggestion, el, type = 'correction') {
    const utils = getUtils();
    const notifications = getNotifications();
    const errorHandler = getErrorHandler();
    
    // Wrap the core logic in error handling
    const safeApplyCorrection = errorHandler?.wrapSync(() => {
      const text = utils.getInputText(input);
      const clean = suggestion.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF])/g, '').trim();
      const cleanOriginal = original.trim();

      // Get text fingerprint to prevent false "text changed" errors
      const currentFingerprint = utils.getTextFingerprint(text);
      const lastFingerprint = window.AI_WRITING_ASSISTANT.state.lastCheckFingerprint;
      
      // Check if original text still exists
      if (!text.includes(cleanOriginal)) {
        // Only show error if text hasn't changed significantly since last check
        if (!lastFingerprint || currentFingerprint === lastFingerprint || 
            utils.getTextFingerprint(text.replace(cleanOriginal, '')).length < 20) {
          notifications.showErrorToast(
            'Text was changed. Suggestion no longer applies.',
            input,
            {
              action: 'Refresh',
              onClick: () => window.AI_WRITING_ASSISTANT.requestQueue.requestCheck(utils.getInputText(input), input, true)
            }
          );
        }
        el.classList.add('removing');
        setTimeout(() => el.remove(), 200);
        return { replaced: false };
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
        notifications.showReplacementFlash(input, clean, cleanOriginal);
        
        // Track consumed suggestion
        const suggestionKey = `${cleanOriginal}->${clean}`;
        window.AI_WRITING_ASSISTANT.state.consumedSuggestions.add(suggestionKey);
      }

      return { replaced };
    }, {
      module: 'replacement',
      function: 'applyCorrection',
      showToast: true,
      fallbackValue: { replaced: false }
    });

    const result = safeApplyCorrection ? safeApplyCorrection() : { replaced: false };
    
    el.classList.add('removing');
    setTimeout(() => {
      el.remove();
      if (document.querySelectorAll('.suggestion-item, .vocab-card').length === 0) {
        errorHandler?.wrapSync(() => {
          window.AI_WRITING_ASSISTANT.dashboard.renderDashboardContent(
            { corrections: [], rephrasing: [], vocabulary: [] }, 
            input
          );
        }, { module: 'replacement', function: 'applyCorrection.cleanup', showToast: false })();
      }
    }, 200);
    
    return result.replaced;
  }

  // ───────────────────────────────────────────────────────────────
  // EXPORTS
  // ───────────────────────────────────────────────────────────────

  window.AI_WRITING_ASSISTANT.replacement = {
    applyCorrection
  };

})();
