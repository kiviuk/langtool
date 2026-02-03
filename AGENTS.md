# AI Writing Assistant - Agent Guidelines

## Build/Test Commands

This is a vanilla Firefox/Chrome extension with no build system. To test:

```bash
# Load extension in Firefox:
# about:debugging -> This Firefox -> Load Temporary Add-on -> select manifest.json

# Load extension in Chrome:
# chrome://extensions -> Developer mode -> Load unpacked -> select this directory

# No automated tests - manual testing required:
# 1. Open any website with text inputs
# 2. Type text to trigger auto-check (800ms debounce)
# 3. Select text to check selection immediately
# 4. Double-click input to check all text
# 5. Test dark mode (system preference)
# 6. Test options page (configure API key, model, settings)
```

## Code Style Guidelines

### JavaScript

**File Structure:**
- background.js: Service worker, OpenRouter API calls, message handling
- shared/models-data.js: Single source of truth for model data (categories, descriptions)
- shared/models.js: Model access layer with fallback logic
- content/state.js: Global state management (includes debug flag)
- content/error-handler.js: Centralized error handling and logging
- content/request-queue.js: API request queuing with rate limiting
- content/replacement.js: Text correction application
- content/input-detection.js: Text input detection and tracking
- content/ui-dashboard.js: Dashboard UI rendering
- content/ui-notifications.js: Toast notifications
- options/options.js: Settings page logic with dynamic model dropdown
- manifest.json: Extension manifest (JSON, no comments)

**Imports & Modules:**
- Background script uses `"type": "module"` in manifest.json
- No external dependencies - use `browser` API for extension functionality
- Content script wrapped in IIFE: `(function() { 'use strict'; ... })();`
- Shared modules loaded via `<script>` tags with absolute paths (/shared/models-data.js)
- Model data exported to `window.AI_WRITING_ASSISTANT_MODELS` for cross-context access
- Use fallback patterns: `window.AI_WRITING_ASSISTANT_MODELS || MODEL_NAMES`

**Constants:**
- `UPPER_SNAKE_CASE` for constants: `const DEBOUNCE_DELAY = 800;`, `const CACHE_DURATION = 60000;`
- Constants declared at file level, before functions

**Model Data:**
- Single source of truth in `shared/models-data.js` - export to `window.AI_WRITING_ASSISTANT_MODELS`
- MODEL_CATEGORIES: Array of category objects `{ label: string, models: string[] }`
- MODEL_DATA: Object mapping model IDs to `{ name: string, description: string, category: string }`
- Categories: Free, Balanced, Premium
- Access via `window.AI_WRITING_ASSISTANT.models` in content scripts

**Naming Conventions:**
- Functions: `camelCase` - `attachInputListener()`, `displaySuggestions()`
- Variables: `camelCase` - `const selectedText`, `let input`
- DOM IDs: kebab-case - `ai-writing-assistant-popup`, `settingsForm`
- CSS classes: prefix-based (ai-*) - `ai-popup-header`, `suggestion-item`
- Event handlers: `handle` prefix - `handleTextInput()`

**Formatting:**
- 2-space indentation
- Double quotes for strings: `const url = 'https://openrouter.ai/api/v1/chat/completions';`
- Template literals for multi-line strings: `` `text ${variable}` ``
- Space after keywords: `if (condition) {`, `function name() {`
- No trailing whitespace
- Max line length: ~100 characters (soft limit)
- DO NOT add comments unless explicitly asked

**Types:**
- Plain JavaScript - no TypeScript, no JSDoc
- Use optional chaining: `data.choices?.[0]?.message?.content`
- Default values: `model = 'openai/gpt-4o-mini'`

**Error Handling:**
- Use `content/error-handler.js` for centralized error handling
- `logAndNotify(error, context, showToast)` - Logs errors and optionally shows toast
- `wrapAsync(fn, options)` - Wraps async functions with try-catch
- `wrapSync(fn, options)` - Wraps sync functions with try-catch
- `makeSafe(fn, fallback)` - Creates safe functions that never throw
- Always `catch` promises: `.catch(error => console.error('Error:', error))`
- Return error messages from background: `{ success: false, error: error.message }`
- Validate API responses: check for `!response.ok`, empty content, missing fields
- Graceful fallbacks: JSON parsing has 5-layer fallback, returns empty arrays on failure

**Debug Mode:**
- Debug flag in `content/state.js` with getter/setter
- Enable via: `window.AI_WRITING_ASSISTANT.state.debug = true`
- Use `debugLog(message, data)` in error-handler.js for conditional logging
- Debug mode outputs detailed logs to console for troubleshooting

**Async Patterns:**
- Use `async/await` instead of callbacks
- Return true from `onMessage` listener for async responses
- Cache API results with timestamps to avoid duplicate calls
- Clean up expired cache entries inline (no setInterval in MV3)

**DOM Manipulation:**
- Use `WeakSet`/`WeakMap` for tracking DOM elements: `const processedInputs = new WeakSet();`
- Use `querySelector` and `querySelectorAll` for element selection
- Event delegation where appropriate
- Event listeners in capture phase: `{ capture: true }` for mouseup/dblclick
- Use `requestAnimationFrame` or `setTimeout` for DOM updates if needed

**Security:**
- Never log API keys or sensitive data
- Use `textContent` instead of `innerHTML` for user content (escape when needed)
- API calls only from background script (no CORS issues)
- `contenteditable` support via `innerText`/`textContent`

### CSS

**Structure:**
- content.css: All popup UI styles, dark mode via `@media (prefers-color-scheme: dark)`
- options.html: Inline `<style>` block for options page
- Base font size: 11px for popup (compact UI)
- Font family: `inherit` (matches page), system fonts for options page

**Naming:**
- Prefixed classes: `ai-*` to avoid conflicts - `.ai-writing-suggestions`, `.ai-popup-header`
- BEM-ish: `.suggestion-item`, `.suggestion-item:hover`, `.suggestion-item.removing`
- Type badges: `.type-badge`, `.type-badge.grammar`, `.type-badge.spelling`

**Formatting:**
- 2-space indentation
- Shorthand properties where appropriate: `margin: 2px 0;`
- px units for layout, em/rem for typography where needed
- Flexbox for layouts: `display: flex; flex-direction: column;`
- Position: `absolute` with high z-index: `2147483647`

**Dark Mode:**
- Use `@media (prefers-color-scheme: dark)` at bottom of file
- Dark bg: `#1e1e1e`, borders: `#444`, text: `#e0e0e0`
- Maintain contrast ratios, use darker shades for hover states

**Browser Extensions Specific:**
- content.js runs in page context (isolated from page scripts via CSS scoping)
- Background script uses `browser` (Firefox) API, falls back to `chrome` for compatibility
- Use `browser.runtime.sendMessage()` for content ↔ background communication
- `browser.storage.local.get/set()` for persistent settings
- MutationObserver for dynamic content detection
- MV3 Service Worker limitations: No setInterval, no DOM access in background
- Content scripts can inject multiple times - use WeakSet to prevent duplicate listeners
- Always check `document.readyState` before DOM manipulation
- Use `web_accessible_resources` in manifest.json to share files across contexts

**Message Passing Patterns:**
- Async responses from background: `return true` in onMessage listener
- Message format: `{ type: 'CHECK_TEXT', text: string, context: object }`
- Response format: `{ success: boolean, result?: object, error?: string }`
- Always handle errors on both sender and receiver sides

**UI/UX Patterns:**
- Popup positioning: Calculate space above/below caret, flip if insufficient space
- Prevent layout shifts: Calculate dimensions before inserting DOM
- Smooth removals: Add CSS class, use setTimeout for animation, then remove element
- Maintain scroll position: Reposition popup after removing suggestion items
- Click outside handling: Use `blur` event with timeout for user interaction window

**Common Patterns:**
- Debouncing: Use `WeakMap` to store timers per element, clearTimeout before setting new one
- Text extraction: For contenteditable use `innerText || textContent`, for inputs use `value`
- Caret tracking: Create mirror div with same styles to calculate position (textarea only)
- Selection detection: Check `window.getSelection().toString().trim()` with minimum length
- Element traversal: Use `parentElement` to find text inputs from clicked elements

**JSON Response Format (from OpenRouter):**
```json
{
  "corrections": [
    { "original": "...", "suggestion": "...", "explanation": "...", "type": "grammar|spelling|style|clarity" }
  ],
  "rephrasing": [
    { "original": "...", "alternatives": ["..."], "context": "..." }
  ],
  "general_tips": ["..."]
}
```

**Options Page Patterns:**
- Dynamic model dropdown: Generate HTML from shared data in `shared/models-data.js`
- Model favorites: Store in `browser.storage.local` with key `favoriteModels`
- Category rendering: Use MODEL_CATEGORIES for grouped display
- Model selection: Persist as `selectedModel` in storage

**Polling Best Practices:**
- Site-specific polling must be wrapped in hostname checks to avoid global overhead
- Example: YouTube polling only runs on YouTube/YouTube Kids domains
- Wrap setInterval: `if (location.hostname.includes('example.com')) { setInterval(fn, interval); }`
- Avoid global intervals that check hostname internally - creates unnecessary timer overhead
- Use MutationObserver for most dynamic content detection instead of polling

**Keyboard Shortcuts:**
- PyCharm-style visual key pill display (`[⌘] [⇧] [D]`)
- Custom shortcut capture with special key support (Enter, Escape, Tab, etc.)
- Storage format: `{ key: 'd', modifiers: ['meta', 'shift'], display: '⌘⇧D' }`
- Global keydown listener in `main.js` with modifier checking
- `toggleDashboard()` function to show/hide dashboard
- Options page integration with Add/Change/Remove buttons
- No browser.commands API dependency - custom implementation works in content script context

**Drag & Drop Fixes:**
- After dragging dashboard, restore `userSelect: ''` to re-enable text selection
- Set `document.body.style.userSelect = 'none'` on drag start (`ui-dashboard.js:117`)
- Restore with `document.body.style.userSelect = ''` on drag end (`main.js:200`)
- Prevents copy/paste functionality loss after dashboard interactions
