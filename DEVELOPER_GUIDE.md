# Junior Developer Guide: Project Architecture

Welcome to the **AI Writing Assistant** project! This guide will help you understand how the extension is built and how to start contributing.

---

## 🏗️ Architecture Overview

The extension operates in two primary contexts:

1.  **Background Script (`background.js`)**: Runs in the background of the browser. It handles communication with external APIs (like OpenRouter) and manages extension-wide state.
2.  **Content Scripts (`content/`)**: Injected into every webpage you visit. These scripts handle the UI, detect user input, and manage the "Writing Assistant" dashboard.

### The Global Namespace
To avoid conflicts with the websites we are injected into, all our logic is encapsulated in a single global object:
`window.AI_WRITING_ASSISTANT`

---

## 📂 Module Map (`content/` directory)

We use a modular approach. Modules are loaded in a specific order (defined in `manifest.json`):

### 1. Foundation Layer
*   **`state.js`**: The single source of truth for the extension's state (e.g., `isDashboardOpen`, `activeInput`). **Must be loaded first.**
*   **`utils.js`**: Pure utility functions (DOM helpers, string manipulation).
*   **`error-handler.js`**: Centralized logging and error reporting. Use this to wrap high-risk code.

### 2. Logic Layer
*   **`input-detection.js`**: Finds textareas, inputs, and contenteditable fields. It attaches listeners to detect when the user types.
*   **`request-queue.js`**: Manages outgoing API requests. It handles debouncing (waiting until the user stops typing) and sends data to `background.js`.
*   **`replacement.js`**: Logic for actually swapping the user's text with the AI's suggested correction.

### 3. UI Layer
*   **`ui-notifications.js`**: Handles the small "indicator" badge and the **Inline Squiggle System**. It uses the Mirror Div technique to position squiggles over textareas.
*   **`ui-dashboard.js`**: The main Draggable Dashboard. Uses Shadow DOM to prevent the website's CSS from breaking our styles. Includes logic for highlighting squiggles on hover.

### 4. Entry Point
*   **`main.js`**: Initializes everything. It starts the `MutationObserver` to watch for new inputs, handles global keyboard shortcuts, and synchronizes UI components on window resize.

---

## 🎨 The Inline Squiggle System (New!)

We use a three-color system to categorize suggestions directly in the input field:
1.  🔴 **Red**: Critical grammar or spelling errors.
2.  🟡 **Yellow**: Vocabulary and clarity suggestions.
3.  🟢 **Green**: Style and rephrasing improvements.

### How Positioning Works
For **Textareas**, we use a "Mirror Div" (found in `utils.js > getMirrorRects`). We clone the textarea's styles into a hidden div, measure the text's coordinates, and then project those coordinates back onto the screen using absolute-positioned SVGs.

### How Interaction Works
*   **Clicking**: Squiggles are covered by a transparent "Interaction Layer". Clicking a squiggle opens the dashboard.
*   **Hovering**: Hovering over a suggestion in the Dashboard will "highlight" the squiggle in the text by dimming others and making the target one more prominent.

---

## 🔄 Data Flow: How it Works

1.  **Detection**: `input-detection.js` finds an input field and attaches a listener.
2.  **Trigger**: User types > 10 characters.
3.  **Queue**: `request-queue.js` catches the event, waits for a "debounce" timeout, then sends the text to the Background Script.
4.  **API**: `background.js` calls OpenRouter API and gets suggestions.
5.  **Response**: Background sends suggestions back to Content Script.
6.  **UI**: `ui-notifications.js` shows a small blue dot. If the user clicks it, `ui-dashboard.js` opens the main panel.
7.  **Action**: User clicks a suggestion; `replacement.js` updates the input field text.

---

## 🛠️ How to Update the Project

### I want to add a new Utility function
1.  Open `content/utils.js`.
2.  Add your function inside the IIFE.
3.  Export it by adding it to the `window.AI_WRITING_ASSISTANT.utils` object at the bottom.

### I want to add a new State variable
1.  Open `content/state.js`.
2.  Define a local variable at the top (e.g., `let myNewFeatureEnabled = false;`).
3.  Add a getter and setter to `window.AI_WRITING_ASSISTANT.state`.
    *   *Tip: Use setters if you want to log changes or trigger side effects when the value changes.*

### I want to change the UI / Styles
1.  **Dashboard Structure**: Edit `content/ui-dashboard.js`. Look for the `renderDashboardContent` or `createDashboard` functions.
2.  **Global Styles**: Edit `content/content.css`.
3.  **Shadow DOM Styles**: In `ui-dashboard.js`, we inject styles directly into the Shadow Root. Look for the `style` tag creation logic.

### I want to add a new API call
1.  **Content side**: Use `browser.runtime.sendMessage({ type: 'MY_NEW_ACTION', data: ... })`.
2.  **Background side**: Open `background.js`, find the `onMessage` listener, and add a case for `'MY_NEW_ACTION'`.

---

## ⚠️ Important Rules for Developers

1.  **Don't Break the Sandbox**: Always use `window.AI_WRITING_ASSISTANT` to access other modules. Never assume a variable is available globally without the namespace.
2.  **Error Handling**: If you write a function that interacts with the DOM or the Network, wrap it in `errorHandler.wrapAsync` or `wrapSync`.
3.  **Shadow DOM**: The Dashboard lives in a Shadow Root. You cannot use `document.querySelector` to find elements inside the dashboard. Use `container.shadowRoot.querySelector` instead.
4.  **Debug Mode**: You can enable detailed logging in the browser console by typing:
    `window.AI_WRITING_ASSISTANT.state.debug = true`
