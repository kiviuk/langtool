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

  function loadSettings() {
    browser.storage.local.get(['apiKey', 'model', 'temperature', 'debounceDelay', 'minLength', 'modelFavorites'], (result) => {
      if (result.apiKey) {
        apiKeyInput.value = result.apiKey;
      }
      if (result.model) {
        modelSelect.value = result.model;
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
      renderFavoritesList();
      renderModelStars();
    });
  }

  function getModelName(modelId) {
    const option = modelSelect.querySelector(`option[value="${modelId}"]`);
    if (option) {
      return option.textContent.trim();
    }
    return modelId;
  }

  function renderModelStars() {
    const starsContainer = document.getElementById('model-stars-container');
    if (!starsContainer) return;

    starsContainer.innerHTML = '';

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
        const isFavorited = favorites.includes(model.value);
        const isFull = favorites.length >= MAX_FAVORITES;

        const modelItem = document.createElement('div');
        modelItem.className = 'model-star-item';

        const star = document.createElement('button');
        star.className = 'model-star-btn' + (isFavorited ? ' active' : '');
        star.textContent = '★';
        star.title = isFavorited ? 'Remove from favorites' : 'Add to favorites';
        star.disabled = !isFavorited && isFull;
        star.onclick = () => toggleFavorite(model.value);

        const nameSpan = document.createElement('span');
        nameSpan.className = 'model-star-name';
        nameSpan.textContent = model.name;

        modelItem.appendChild(star);
        modelItem.appendChild(nameSpan);
        groupDiv.appendChild(modelItem);
      });

      starsContainer.appendChild(groupDiv);
    });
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
});
