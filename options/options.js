document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('settingsForm');
  const apiKeyInput = document.getElementById('apiKey');
  const modelSelect = document.getElementById('model');
  const temperatureInput = document.getElementById('temperature');
  const debounceDelayInput = document.getElementById('debounceDelay');
  const minLengthInput = document.getElementById('minLength');
  const toggleApiKeyBtn = document.getElementById('toggleApiKey');
  const successMessage = document.getElementById('successMessage');

  const tempValue = document.getElementById('tempValue');
  const debounceValue = document.getElementById('debounceValue');
  const lengthValue = document.getElementById('lengthValue');

  const MAX_FAVORITES = 5;
  let favorites = [];

  // Get model data from shared file or fallback
  const MODEL_DATA = window.AI_WRITING_ASSISTANT_MODELS?.MODEL_DATA || {};
  const MODEL_CATEGORIES = window.AI_WRITING_ASSISTANT_MODELS?.MODEL_CATEGORIES || [];
  const getModelDisplayName = window.AI_WRITING_ASSISTANT_MODELS?.getModelDisplayName || 
    (modelId => MODEL_DATA[modelId] || modelId);

  // Populate model dropdown dynamically
  function populateModelDropdown() {
    modelSelect.innerHTML = '';
    
    if (!MODEL_CATEGORIES.length) {
      // Fallback if shared data not available
      modelSelect.innerHTML = `
        <optgroup label="🆓 Free Models">
          <option value="meta-llama/llama-3.3-70b-instruct:free">Llama 3.3 70B (FREE) - Strong open model</option>
          <option value="deepseek/deepseek-v3:free">DeepSeek V3 (FREE) - Very capable, cheap</option>
          <option value="tngtech/deepseek-r1t2-chimera:free">DeepSeek R1T2 (FREE) - Creative/story focused</option>
          <option value="qwen/qwen3-coder:free">Qwen3 Coder (FREE) - Coding specialist</option>
          <option value="nvidia/nemotron-3-nano-30b-a3b:free">Nemotron 3 Nano 30B (FREE) - NVIDIA's new small model</option>
          <option value="google/gemini-2.0-flash-lite-001">Gemini 2.0 Flash Lite - Fast & lightweight</option>
        </optgroup>
        <optgroup label="⚖️ Balanced (Quality + Speed)">
          <option value="google/gemini-2.0-flash-001">Gemini 2.0 Flash - Fast, 1M context, multimodal</option>
          <option value="deepseek/deepseek-v3">DeepSeek V3 - Very cheap & capable</option>
          <option value="meta-llama/llama-3.3-70b-instruct">Llama 3.3 70B - Strong open model, good price</option>
          <option value="qwen/qwen3-235b-a22b-2507">Qwen3 235B - Top open model, frequent updates</option>
          <option value="openai/gpt-4o-mini">GPT-4o Mini - Reliable, affordable</option>
        </optgroup>
        <optgroup label="🏆 Premium Quality">
          <option value="anthropic/claude-sonnet-4">Claude 4 Sonnet - Best overall quality</option>
          <option value="anthropic/claude-opus-4">Claude 4 Opus - Maximum quality (expensive)</option>
          <option value="google/gemini-2.5-pro">Gemini 2.5 Pro - Premium, large context</option>
        </optgroup>`;
      return;
    }

    // Populate from shared categories
    MODEL_CATEGORIES.forEach(category => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = category.label;
      
      category.models.forEach(modelId => {
        const displayName = getModelDisplayName(modelId);
        const description = category.descriptions?.[modelId] || '';
        const optionText = description ? `${displayName} - ${description}` : displayName;
        
        const option = document.createElement('option');
        option.value = modelId;
        option.textContent = optionText;
        optgroup.appendChild(option);
      });
      
      modelSelect.appendChild(optgroup);
    });
  }

  function loadSettings() {
    browser.storage.local.get(['apiKey', 'model', 'temperature', 'debounceDelay', 'minLength', 'modelFavorites'], (result) => {
      if (result.apiKey) {
        apiKeyInput.value = result.apiKey;
      }
      if (result.temperature !== undefined) {
        temperatureInput.value = result.temperature;
        tempValue.textContent = result.temperature;
      }
      if (result.debounceDelay !== undefined) {
        debounceDelayInput.value = result.debounceDelay;
        debounceValue.textContent = result.debounceDelay;
      }
      if (result.minLength !== undefined) {
        minLengthInput.value = result.minLength;
        lengthValue.textContent = result.minLength;
      }
      favorites = result.modelFavorites || [];
      
      // Populate dropdown before setting selected value
      populateModelDropdown();
      
      if (result.model) {
        modelSelect.value = result.model;
      }
      
      renderFavoritesList();
      renderModelStars();
    });
  }

  function getModelName(modelId) {
    // First try to get from dropdown option
    const option = modelSelect.querySelector(`option[value="${modelId}"]`);
    if (option) {
      return option.textContent.trim();
    }
    
    // Fallback to shared display name
    return getModelDisplayName(modelId);
  }

  function renderModelStars() {
    const starsContainer = document.getElementById('model-stars-container');
    if (!starsContainer) return;

    starsContainer.innerHTML = '';

    if (!MODEL_CATEGORIES.length) {
      // Fallback: use dropdown options
      const modelOptions = Array.from(modelSelect.querySelectorAll('option[value]'));
      const groupedModels = {};

      modelOptions.forEach(option => {
        const group = option.parentElement.label || 'Other';
        if (!groupedModels[group]) {
          groupedModels[group] = [];
        }
        groupedModels[group].push({
          value: option.value,
          name: option.textContent.trim()
        });
      });

      Object.keys(groupedModels).forEach(groupName => {
        const groupDiv = document.createElement('div');
        groupDiv.className = 'model-group';

        const groupLabel = document.createElement('div');
        groupLabel.className = 'model-group-label';
        groupLabel.textContent = groupName;
        groupDiv.appendChild(groupLabel);

        groupedModels[groupName].forEach(model => {
          renderModelStar(model.value, model.name, groupDiv);
        });

        starsContainer.appendChild(groupDiv);
      });
    } else {
      // Use shared categories
      MODEL_CATEGORIES.forEach(category => {
        const groupDiv = document.createElement('div');
        groupDiv.className = 'model-group';

        const groupLabel = document.createElement('div');
        groupLabel.className = 'model-group-label';
        groupLabel.textContent = category.label;
        groupDiv.appendChild(groupLabel);

        category.models.forEach(modelId => {
          const displayName = getModelDisplayName(modelId);
          const description = category.descriptions?.[modelId] || '';
          const fullName = description ? `${displayName} - ${description}` : displayName;
          renderModelStar(modelId, fullName, groupDiv);
        });

        starsContainer.appendChild(groupDiv);
      });
    }
  }

  function renderModelStar(modelId, modelName, container) {
    const isFavorited = favorites.includes(modelId);
    const isFull = favorites.length >= MAX_FAVORITES;

    const modelItem = document.createElement('div');
    modelItem.className = 'model-star-item';

    const star = document.createElement('button');
    star.className = 'model-star-btn' + (isFavorited ? ' active' : '');
    star.textContent = '★';
    star.title = isFavorited ? 'Remove from favorites' : 'Add to favorites';
    star.disabled = !isFavorited && isFull;
    star.onclick = () => toggleFavorite(modelId);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'model-star-name';
    nameSpan.textContent = modelName;

    modelItem.appendChild(star);
    modelItem.appendChild(nameSpan);
    container.appendChild(modelItem);
  }

  function renderFavoritesList() {
    const container = document.getElementById('favorites-list');
    if (!container) return;

    container.innerHTML = '';

    if (favorites.length === 0) {
      container.innerHTML = '<p class="note" style="margin:0;color:#94a3b8;">No favorites yet. Click stars below to add up to 5 models.</p>';
      return;
    }

    const header = document.createElement('div');
    header.className = 'fav-header';
    header.innerHTML = `
      <span class="fav-header-title">Favorites (${favorites.length}/${MAX_FAVORITES})</span>
      <button class="clear-favs" id="clear-favs">Clear all</button>
    `;
    container.appendChild(header);

    favorites.forEach(modelId => {
      const item = document.createElement('div');
      item.className = 'favorite-item';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'favorite-item-name';
      nameSpan.textContent = getModelName(modelId);

      const removeBtn = document.createElement('button');
      removeBtn.className = 'favorite-remove';
      removeBtn.textContent = '✕';
      removeBtn.onclick = () => removeFavorite(modelId);

      item.appendChild(nameSpan);
      item.appendChild(removeBtn);
      container.appendChild(item);
    });

    document.getElementById('clear-favs').onclick = () => {
      favorites = [];
      browser.storage.local.set({ modelFavorites: favorites });
      renderFavoritesList();
      renderModelStars();
    };
  }

  function toggleFavorite(modelId) {
    const index = favorites.indexOf(modelId);
    if (index > -1) {
      favorites.splice(index, 1);
    } else if (favorites.length < MAX_FAVORITES) {
      favorites.push(modelId);
    } else {
      return;
    }
    browser.storage.local.set({ modelFavorites: favorites });
    renderFavoritesList();
    renderModelStars();
  }

  function removeFavorite(modelId) {
    favorites = favorites.filter(f => f !== modelId);
    browser.storage.local.set({ modelFavorites: favorites });
    renderFavoritesList();
    renderModelStars();
  }

  function saveSettings() {
    const settings = {
      apiKey: apiKeyInput.value.trim(),
      model: modelSelect.value,
      temperature: parseFloat(temperatureInput.value),
      debounceDelay: parseInt(debounceDelayInput.value),
      minLength: parseInt(minLengthInput.value)
    };

    browser.storage.local.set(settings, () => {
      successMessage.classList.add('show');
      setTimeout(() => {
        successMessage.classList.remove('show');
      }, 3000);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings();
  });

  toggleApiKeyBtn.addEventListener('click', () => {
    if (apiKeyInput.type === 'password') {
      apiKeyInput.type = 'text';
      toggleApiKeyBtn.textContent = 'Hide';
    } else {
      apiKeyInput.type = 'password';
      toggleApiKeyBtn.textContent = 'Show';
    }
  });

  temperatureInput.addEventListener('input', () => {
    tempValue.textContent = temperatureInput.value;
  });

  debounceDelayInput.addEventListener('input', () => {
    debounceValue.textContent = debounceDelayInput.value;
  });

  minLengthInput.addEventListener('input', () => {
    lengthValue.textContent = minLengthInput.value;
  });

  document.getElementById('testApiBtn').addEventListener('click', async () => {
    const testMessage = document.getElementById('testMessage');
    const successMsg = document.getElementById('successMessage');

    successMsg.classList.remove('show');
    testMessage.style.display = 'block';
    testMessage.textContent = '⏳ Testing API connection...';

    try {
      const response = await browser.runtime.sendMessage({
        type: 'CHECK_TEXT',
        text: 'This is a test.',
        context: { paragraph: 'This is a test.', force: true, model: modelSelect.value }
      });

      if (response.success) {
        testMessage.style.background = '#dcfce7';
        testMessage.style.color = '#166534';
        testMessage.textContent = '✅ API connection successful!';
      } else {
        testMessage.style.background = '#fef2f2';
        testMessage.style.color = '#dc2626';
        testMessage.textContent = '❌ ' + (response.error || 'Connection failed');
      }
    } catch (error) {
      testMessage.style.background = '#fef2f2';
      testMessage.style.color = '#dc2626';
      testMessage.textContent = '❌ ' + error.message;
    }

    setTimeout(() => {
      testMessage.style.display = 'none';
      testMessage.style.background = '#dbeafe';
      testMessage.style.color = '#1e40af';
    }, 5000);
  });

  loadSettings();

  // Keyboard Shortcut Setup
  initKeyboardShortcutUI();
});

function initKeyboardShortcutUI() {
  const addShortcutBtn = document.getElementById('addShortcutBtn');
  const removeShortcutBtn = document.getElementById('removeShortcutBtn');
  const shortcutDisplay = document.getElementById('shortcutDisplay');
  const shortcutDialog = document.getElementById('shortcutDialog');
  const captureArea = document.getElementById('captureArea');
  const capturedKeys = document.getElementById('capturedKeys');
  const conflictWarning = document.getElementById('conflictWarning');
  const warningText = conflictWarning.querySelector('.warning-text');
  const cancelShortcutBtn = document.getElementById('cancelShortcutBtn');
  const okShortcutBtn = document.getElementById('okShortcutBtn');
  const specialKeysBtn = document.getElementById('specialKeysBtn');
  const specialKeysDialog = document.getElementById('specialKeysDialog');
  const closeSpecialKeysBtn = document.getElementById('closeSpecialKeysBtn');

  let currentCombo = null;

  // Load existing shortcut
  function loadShortcut() {
    browser.storage.local.get('keyboardShortcut', (data) => {
      if (data.keyboardShortcut) {
        shortcutDisplay.innerHTML = '';
        renderKeyPills(data.keyboardShortcut, shortcutDisplay);
        addShortcutBtn.textContent = 'Change...';
        removeShortcutBtn.classList.remove('hidden');
      } else {
        shortcutDisplay.innerHTML = '<span class="no-shortcut">Not set</span>';
        addShortcutBtn.textContent = 'Add Shortcut...';
        removeShortcutBtn.classList.add('hidden');
      }
    });
  }

  // Render key pills
  function renderKeyPills(shortcut, container) {
    shortcut.modifiers.forEach(mod => {
      const pill = document.createElement('span');
      pill.className = `key-pill modifier ${mod}`;
      const symbol = getModifierSymbol(mod);
      pill.textContent = symbol;
      container.appendChild(pill);
    });

    const keyPill = document.createElement('span');
    keyPill.className = 'key-pill letter';
    keyPill.textContent = getKeyDisplay(shortcut.key);
    container.appendChild(keyPill);
  }

  function getModifierSymbol(mod) {
    const symbols = {
      meta: '⌘',
      ctrl: 'Ctrl',
      shift: '⇧',
      alt: '⌥'
    };
    return symbols[mod] || mod;
  }

  function getKeyDisplay(key) {
    if (key === ' ') return 'Space';
    return key.toUpperCase();
  }

  // Open capture dialog
  addShortcutBtn.addEventListener('click', () => {
    shortcutDialog.classList.remove('hidden');
    captureArea.classList.add('active');
    capturedKeys.innerHTML = '<span class="placeholder">Press shortcut keys...</span>';
    conflictWarning.classList.add('hidden');
    okShortcutBtn.disabled = true;
    currentCombo = null;

    setTimeout(() => {
      document.addEventListener('keydown', handleKeyPress, true);
    }, 100);
  });

  // Close capture dialog
  function closeDialog() {
    shortcutDialog.classList.add('hidden');
    captureArea.classList.remove('active');
    document.removeEventListener('keydown', handleKeyPress, true);
    currentCombo = null;
  }

  cancelShortcutBtn.addEventListener('click', closeDialog);

  // Handle key press in capture dialog
  async function handleKeyPress(e) {
    e.preventDefault();
    e.stopPropagation();

    // Ignore modifier-only presses
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
      return;
    }

    const modifiers = [];
    if (e.metaKey) modifiers.push('meta');
    if (e.ctrlKey) modifiers.push('ctrl');
    if (e.shiftKey) modifiers.push('shift');
    if (e.altKey) modifiers.push('alt');

    // Require at least one modifier
    if (modifiers.length === 0) {
      capturedKeys.innerHTML = '<span class="placeholder">Please include a modifier key (Cmd, Ctrl, Shift, or Alt)</span>';
      conflictWarning.classList.add('hidden');
      okShortcutBtn.disabled = true;
      return;
    }

    currentCombo = {
      key: e.key.toLowerCase(),
      modifiers: modifiers.sort(),
      display: formatDisplay(modifiers, e.key)
    };

    // Display captured keys
    capturedKeys.innerHTML = '';
    currentCombo.modifiers.forEach(mod => {
      const pill = document.createElement('span');
      pill.className = `key-pill modifier ${mod}`;
      pill.textContent = getModifierSymbol(mod);
      capturedKeys.appendChild(pill);
    });

    const keyPill = document.createElement('span');
    keyPill.className = 'key-pill letter';
    keyPill.textContent = getKeyDisplay(e.key);
    capturedKeys.appendChild(keyPill);

    // Always enable OK button when valid combo captured
    conflictWarning.classList.add('hidden');
    okShortcutBtn.disabled = false;
  }

  function formatDisplay(modifiers, key) {
    return modifiers.map(getModifierSymbol).join('') + getKeyDisplay(key);
  }

  // Save shortcut
  okShortcutBtn.addEventListener('click', () => {
    if (currentCombo) {
      browser.storage.local.set({ keyboardShortcut: currentCombo }, () => {
        loadShortcut();
        closeDialog();
      });
    }
  });

  // Remove shortcut
  removeShortcutBtn.addEventListener('click', () => {
    browser.storage.local.remove('keyboardShortcut', () => {
      loadShortcut();
    });
  });

  // Special keys dialog
  specialKeysBtn.addEventListener('click', () => {
    specialKeysDialog.classList.remove('hidden');
  });

  closeSpecialKeysBtn.addEventListener('click', () => {
    specialKeysDialog.classList.add('hidden');
  });

  // Special key buttons
  specialKeysDialog.querySelectorAll('.special-keys-grid button').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.key;

      if (currentCombo) {
        currentCombo.key = key.toLowerCase();
        currentCombo.display = formatDisplay(currentCombo.modifiers, key);

        capturedKeys.innerHTML = '';
        currentCombo.modifiers.forEach(mod => {
          const pill = document.createElement('span');
          pill.className = `key-pill modifier ${mod}`;
          pill.textContent = getModifierSymbol(mod);
          capturedKeys.appendChild(pill);
        });

        const keyPill = document.createElement('span');
        keyPill.className = 'key-pill letter';
        keyPill.textContent = getKeyDisplay(key);
        capturedKeys.appendChild(keyPill);

        checkConflict(currentCombo).then(conflict => {
          if (conflict) {
            warningText.textContent = conflict.message;
            conflictWarning.classList.remove('hidden');
            okShortcutBtn.disabled = true;
          } else {
            conflictWarning.classList.add('hidden');
            okShortcutBtn.disabled = false;
          }
        });
      }

      specialKeysDialog.classList.add('hidden');
    });
  });

  loadShortcut();
}
