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

  function loadSettings() {
    browser.storage.local.get(['apiKey', 'model', 'temperature', 'debounceDelay', 'minLength'], (result) => {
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
    });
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
        setTimeout(() => { testMessage.style.display = 'none'; }, 5000);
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
  });

  loadSettings();
});
