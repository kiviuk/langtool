# Code Refactoring Progress

## ✅ Completed (Quick Wins)

### 1. Extracted Options CSS to Separate File ✅
**Impact:** High  
**Files Changed:**
- Created `options/options.css` (331 lines)
- Updated `options/options.html` to use `<link rel="stylesheet" href="options.css">`
- **Result:** options.html reduced from 352 lines → 125 lines (64% smaller!)

**Benefits:**
- Much easier to maintain CSS independently
- options.html is now just structure/content
- Can be cached separately by browser
- Easier to add dark mode or themes later

### 2. Created Shared Constants ✅
**Files Created:**
- `shared/constants.js` - All constants (API URLs, timeouts, durations, etc.)
- `shared/models.js` - Model ID to display name mapping

**Benefits:**
- Single source of truth for constants
- Easy to update values in one place
- Ready for future modularization

### 3. Added Section Comments to content.js ✅
**Impact:** Medium
**Changes:**
- Added 5 clear section dividers with visual separators
- Organized code into logical sections:
  - Constants & State
  - Initialization & Event Listeners
  - Input Detection & Processing
  - Dashboard UI - Display & Rendering
  - Text Replacement Logic
  - Notifications - Flash, Toasts & Indicators
  - Utility Functions - Positioning, Coordinates, Helpers

**Benefits:**
- Much easier to navigate large file
- Clear separation of concerns
- Easier to understand code flow
- Prepared for future modularization

### 4. Organized Folder Structure ✅
**Impact:** High
**Changes:**
- Created `content/`, `options/`, `shared/` directories
- Moved all files to proper locations
- Updated `manifest.json` with new paths

**New Structure:**
```
language-tool/
├── manifest.json
├── background.js
├── content/
│   ├── content.js
│   └── content.css
├── options/
│   ├── options.html
│   ├── options.css
│   └── options.js
└── shared/
    ├── constants.js
    └── models.js
```

**Benefits:**
- Clear separation of concerns at directory level
- Easier to find related files
- Better mental model of the codebase
- Industry-standard organization
- Prepared for future growth

## 📋 Recommended Next Steps

### High Priority (< 2 hours)

#### A. Add Section Comments to content.js
Add clear visual separators to organize the ~700-line file:

```javascript
// ═══════════════════════════════════════════════════════════════
// CONSTANTS & STATE
// ═══════════════════════════════════════════════════════════════

// ───────────────────────────────────────────────────────────────
// INITIALIZATION & EVENT LISTENERS
// ───────────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────
// INPUT DETECTION & PROCESSING
// ───────────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────
// DASHBOARD UI
// ───────────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────
// TEXT REPLACEMENT
// ───────────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────
// NOTIFICATIONS (Flash & Toasts)
// ───────────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────
// UTILITIES
// ───────────────────────────────────────────────────────────────
```

**Benefit:** Immediately improves code navigation without changing functionality

#### B. Use Shared Constants
Update files to import from `shared/constants.js` and `shared/models.js`:
- background.js → Use OPENROUTER_API_URL, CACHE_DURATION, etc.
- content.js → Use DEBOUNCE_DELAY, MIN_LENGTH, etc.
- options.js → Use MAX_FAVORITES, model names from models.js

**Note:** May require build step or script concatenation for MV3 compatibility

### Medium Priority (2-4 hours)

#### C. Split content.js into Logical Modules
Suggested structure:

```
content/
├── main.js                 # Entry point, init(), global event listeners
├── input-detection.js      # findAllTextInputs, attachInputListener, YouTube polling
├── text-processing.js      # requestCheck, processQueue, performRequest
├── ui-dashboard.js         # displaySuggestions, renderDashboardContent, createItems
├── ui-notifications.js     # showReplacementFlash, showErrorToast, showIndicator
├── replacement.js          # applyCorrection, calculateFlashDuration
└── utils.js               # getCursorCoords, getCaretCoordinates, clampPosition
```

**Method 1 (No Build):** Keep IIFE structure, just split into logical sections with comments  
**Method 2 (With Build):** Use ES6 modules + bundler (esbuild/rollup) to create single content.js

#### D. Extract Dashboard Rendering to Component-Like Functions
Instead of huge template strings, create small reusable functions:

```javascript
// ui-dashboard.js
function createSuggestionItem({original, suggestion, explanation, type}, onApply) {
  const item = document.createElement('div');
  item.className = 'suggestion-item';
  // ... clean component logic
  return item;
}

function createRephraseCard({original, alternatives}, onApply) {
  // ...
}

function createVocabCard({word, synonym, symbol, context}, onApply) {
  // ...
}
```

### Low Priority (Nice to Have)

#### E. Dark Mode with CSS Variables
Replace duplicated dark mode rules with CSS variables:

```css
:root {
  --bg-primary: white;
  --text-primary: #1e293b;
  --border-color: #e2e8f0;
  /* ... */
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #1e1e1e;
    --text-primary: #e0e0e0;
    --border-color: #444;
  }
}
```

#### F. Build Tool Setup (Optional)
If you want to use ES6 modules properly:

```bash
npm init -y
npm install --save-dev esbuild

# package.json script:
"build": "esbuild content/*.js --bundle --outfile=dist/content.js"
```

## Current File Structure

```
language-tool/
├── manifest.json
├── background.js           (146 lines - CLEAN ✅)
├── content.js             (~725 lines - NEEDS ORGANIZATION ⚠️)
├── content.css            (542 lines - OK)
├── options.html           (125 lines - CLEAN ✅)
├── options.css            (331 lines - NEW ✅)
├── options.js             (230 lines - OK)
└── shared/
    ├── constants.js       (NEW ✅)
    └── models.js          (NEW ✅)
```

## Recommended Target Structure

```
language-tool/
├── manifest.json
├── background.js
├── shared/
│   ├── constants.js
│   └── models.js
├── content/
│   ├── content.js         (or main.js if splitting)
│   ├── content.css
│   └── (modules if splitting)
├── options/
│   ├── options.html
│   ├── options.css
│   └── options.js
└── (optional) build/
    └── (bundled files for production)
```

## Metrics

### Before Refactoring
- options.html: 352 lines (with inline CSS)
- Total complexity: Very High (content.js god-file)

### After Quick Wins
- options.html: 125 lines (64% reduction ✅)
- options.css: 331 lines (separated ✅)
- Shared constants: Centralized ✅
- Total complexity: High (content.js still large)

### After Full Refactor (Estimated)
- content.js: ~150 lines (entry point only)
- content modules: 6 files x ~100-150 lines each
- Total complexity: Medium (well-organized, testable)

## Questions for Next Session

1. **Build tool preference?**
   - Option A: Keep it simple, no build (just better organization + comments)
   - Option B: Use esbuild/rollup for proper ES6 modules
   - Option C: Hybrid (modules during dev, manual concatenation for prod)

2. **How far to go?**
   - Just add section comments? (10 minutes)
   - Split into modules but keep IIFE? (1-2 hours)
   - Full ES6 module setup with build? (3-4 hours)

3. **Priority areas?**
   - Dashboard rendering (most complex UI logic)
   - Text replacement (most error-prone logic)
   - Input detection (YouTube hacks, etc.)

## Testing After Refactoring

- [ ] Extension loads without errors
- [ ] Options page CSS renders correctly
- [ ] Text selection triggers AI check
- [ ] Double-click shows synonyms
- [ ] Replacements work (grammar, rephrase, vocabulary)
- [ ] Flash notifications appear with correct durations
- [ ] ESC key works (flash → dashboard priority)
- [ ] Favorites management works
- [ ] Dashboard drag & drop works
