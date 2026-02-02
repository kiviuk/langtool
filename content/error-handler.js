// Centralized error handling and logging
// Provides consistent error reporting across all modules

window.AI_WRITING_ASSISTANT = window.AI_WRITING_ASSISTANT || {};

(function() {
  'use strict';

  const getState = () => window.AI_WRITING_ASSISTANT.state;
  const getNotifications = () => window.AI_WRITING_ASSISTANT.notifications;

  // Default error context for unknown errors
  const UNKNOWN_ERROR_CONTEXT = {
    module: 'unknown',
    function: 'unknown',
    timestamp: () => new Date().toISOString()
  };

  /**
   * Logs an error to console and optionally shows a user-facing notification
   * @param {Error|string} error - The error object or error message
   * @param {object} context - Additional context about where/why the error occurred
   * @param {boolean} showToast - Whether to show a toast notification to user
   */
  function logAndNotify(error, context = {}, showToast = false) {
    const errorMessage = error.message || error;
    const errorStack = error.stack || '';
    const debug = getState()?.debug || false;
    
    // Always log to console
    console.error('[AI Writing Assistant Error]', {
      message: errorMessage,
      stack: errorStack,
      context,
      timestamp: new Date().toISOString()
    });

    // Debug mode shows more details
    if (debug) {
      console.debug('[AI Debug] Error details:', {
        error,
        context,
        state: getState(),
        windowKeys: Object.keys(window).filter(k => k.includes('AI_WRITING')),
        modules: Object.keys(window.AI_WRITING_ASSISTANT || {})
      });
    }

    // Optionally show toast notification to user
    if (showToast && getNotifications()?.showErrorToast) {
      const notifications = getNotifications();
      const input = context.input || null;
      const toastOptions = {
        action: context.action || 'Dismiss',
        onClick: context.onClick || (() => {})
      };
      
      notifications.showErrorToast(errorMessage, input, toastOptions);
    }
  }

  /**
   * Wraps an async function with error handling
   * @param {Function} fn - The async function to wrap
   * @param {object} options - Configuration options
   * @param {string} options.module - Module name for logging
   * @param {string} options.function - Function name for logging
   * @param {boolean} options.showToast - Show toast on error
   * @param {*} options.fallbackValue - Value to return on error
   * @returns {Function} Wrapped function with error handling
   */
  function wrapAsync(fn, options = {}) {
    return async function(...args) {
      const moduleName = options.module || 'unknown';
      const functionName = options.function || fn.name || 'anonymous';
      const showToast = options.showToast || false;
      const fallbackValue = options.fallbackValue;
      
      try {
        if (getState()?.debug) {
          console.debug(`[AI Debug] ${moduleName}.${functionName} called with args:`, args);
        }
        
        const result = await fn.apply(this, args);
        
        if (getState()?.debug) {
          console.debug(`[AI Debug] ${moduleName}.${functionName} succeeded`);
        }
        
        return result;
      } catch (error) {
        logAndNotify(error, {
          module: moduleName,
          function: functionName,
          args: args.length > 0 ? args.slice(0, 3).map(a => 
            typeof a === 'string' ? a.substring(0, 100) + (a.length > 100 ? '...' : '') : 
            typeof a === 'object' ? '[Object]' : 
            String(a)
          ) : [],
          ...options.context
        }, showToast);
        
        // Re-throw unless we have a fallback value
        if (fallbackValue !== undefined) {
          return fallbackValue;
        }
        throw error;
      }
    };
  }

  /**
   * Wraps a synchronous function with error handling
   * @param {Function} fn - The sync function to wrap
   * @param {object} options - Configuration options
   * @param {string} options.module - Module name for logging
   * @param {string} options.function - Function name for logging
   * @param {boolean} options.showToast - Show toast on error
   * @param {*} options.fallbackValue - Value to return on error
   * @returns {Function} Wrapped function with error handling
   */
  function wrapSync(fn, options = {}) {
    return function(...args) {
      const moduleName = options.module || 'unknown';
      const functionName = options.function || fn.name || 'anonymous';
      const showToast = options.showToast || false;
      const fallbackValue = options.fallbackValue;
      
      try {
        if (getState()?.debug) {
          console.debug(`[AI Debug] ${moduleName}.${functionName} called with args:`, args);
        }
        
        const result = fn.apply(this, args);
        
        if (getState()?.debug) {
          console.debug(`[AI Debug] ${moduleName}.${functionName} succeeded`);
        }
        
        return result;
      } catch (error) {
        logAndNotify(error, {
          module: moduleName,
          function: functionName,
          args: args.length > 0 ? args.slice(0, 3).map(a => 
            typeof a === 'string' ? a.substring(0, 100) + (a.length > 100 ? '...' : '') : 
            typeof a === 'object' ? '[Object]' : 
            String(a)
          ) : [],
          ...options.context
        }, showToast);
        
        // Return fallback value if provided
        if (fallbackValue !== undefined) {
          return fallbackValue;
        }
        throw error;
      }
    };
  }

  /**
   * Creates a safe version of a function that always returns (never throws)
   * @param {Function} fn - Function to make safe
   * @param {*} fallbackValue - Value to return on error
   * @returns {Function} Safe function that never throws
   */
  function makeSafe(fn, fallbackValue = null) {
    return function(...args) {
      try {
        return fn.apply(this, args);
      } catch (error) {
        logAndNotify(error, {
          module: 'safe-wrapper',
          function: fn.name || 'anonymous',
          args: args.length
        }, false);
        return fallbackValue;
      }
    };
  }

  /**
   * Logs debug information if debug mode is enabled
   * @param {string} message - Debug message
   * @param {*} data - Additional debug data
   */
  function debugLog(message, data = null) {
    if (getState()?.debug) {
      console.debug(`[AI Debug] ${message}`, data || '');
    }
  }

  /**
   * Validates that required modules are loaded before proceeding
   * @param {string[]} moduleNames - Array of module names to check
   * @returns {boolean} True if all modules are loaded
   */
  function ensureModulesLoaded(moduleNames) {
    const missingModules = moduleNames.filter(name => 
      !window.AI_WRITING_ASSISTANT[name]
    );
    
    if (missingModules.length > 0) {
      logAndNotify(`Required modules not loaded: ${missingModules.join(', ')}`, {
        module: 'error-handler',
        function: 'ensureModulesLoaded',
        missingModules
      }, false);
      return false;
    }
    
    return true;
  }

  // Export to global namespace
  window.AI_WRITING_ASSISTANT.errorHandler = {
    logAndNotify,
    wrapAsync,
    wrapSync,
    makeSafe,
    debugLog,
    ensureModulesLoaded,
    UNKNOWN_ERROR_CONTEXT
  };

})();