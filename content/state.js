// Shared state and constants
// This file MUST be loaded FIRST before all other content scripts

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  // Constants
  const DEBOUNCE_DELAY = 800;
  const MIN_LENGTH = 10;
  const REFRESH_THRESHOLD = 50;

  // State
  const processedInputs = new WeakSet();
  const debounceTimers = new WeakMap();
  const requestQueue = [];

   let isDashboardOpen = false;
  let currentResults = null;
  let activeInput = null;
  let isChecking = false;
  let isDragging = false;
  let dragX = 0;
  let dragY = 0;
  let savedDashboardPosition = null;
  let lastCheckedTextLength = 0;
  let currentFlash = null;
  let flashAutoRemoveTimer = null;
  let isProcessingQueue = false;
   let debug = false;
  let keyboardShortcut = null;
  let lastWordCount = 0;
  let lastCheckFingerprint = null;
  let consumedSuggestions = new Set();

  // Export to global namespace
  window.AI_WRITING_ASSISTANT.state = {
    // Constants
    DEBOUNCE_DELAY,
    MIN_LENGTH,
    REFRESH_THRESHOLD,
    
    // Collections
    processedInputs,
    debounceTimers,
    requestQueue,
    
    // Flags & State - use getters/setters for reactive updates
    get isDashboardOpen() { return isDashboardOpen; },
    set isDashboardOpen(val) { isDashboardOpen = val; },
    
    get currentResults() { return currentResults; },
    set currentResults(val) { currentResults = val; },
    
    get activeInput() { return activeInput; },
    set activeInput(val) { activeInput = val; },
    
    get isChecking() { return isChecking; },
    set isChecking(val) { isChecking = val; },
    
    get isDragging() { return isDragging; },
    set isDragging(val) { isDragging = val; },
    
    get dragX() { return dragX; },
    set dragX(val) { dragX = val; },
    
    get dragY() { return dragY; },
    set dragY(val) { dragY = val; },
    
    get savedDashboardPosition() { return savedDashboardPosition; },
    set savedDashboardPosition(val) { savedDashboardPosition = val; },
    
    get lastCheckedTextLength() { return lastCheckedTextLength; },
    set lastCheckedTextLength(val) { lastCheckedTextLength = val; },
    
    get currentFlash() { return currentFlash; },
    set currentFlash(val) { currentFlash = val; },
    
    get flashAutoRemoveTimer() { return flashAutoRemoveTimer; },
    set flashAutoRemoveTimer(val) { flashAutoRemoveTimer = val; },
    
    get isProcessingQueue() { return isProcessingQueue; },
    set isProcessingQueue(val) { isProcessingQueue = val; },
    
    get debug() { return debug; },
    set debug(val) {
      debug = val;
      console.log(`[AI Writing Assistant] Debug mode ${val ? 'enabled' : 'disabled'}`);
    },

    get keyboardShortcut() { return keyboardShortcut; },
    set keyboardShortcut(val) { keyboardShortcut = val; },

    get lastWordCount() { return lastWordCount; },
    set lastWordCount(val) { lastWordCount = val; },

    get lastCheckFingerprint() { return lastCheckFingerprint; },
    set lastCheckFingerprint(val) { lastCheckFingerprint = val; },

    get consumedSuggestions() { return consumedSuggestions; },
    set consumedSuggestions(val) { consumedSuggestions = val; },

    get consumedSuggestions() { return consumedSuggestions; },
    set consumedSuggestions(val) { consumedSuggestions = val; }
  };

})();
