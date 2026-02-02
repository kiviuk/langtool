// Shared constants across all extension files

// API Configuration
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const CACHE_DURATION = 60000; // 60 seconds
const MAX_RETRIES = 2;
const RETRY_DELAY = 1000; // 1 second

// UI Configuration
const DEBOUNCE_DELAY = 800; // milliseconds
const MIN_LENGTH = 10; // minimum text length to check
const REFRESH_THRESHOLD = 50; // character delta to trigger refresh

// Favorites
const MAX_FAVORITES = 5;

// Flash Notification Durations
const FLASH_DURATION_TIERS = {
  SHORT: 1500,      // < 20 chars
  MEDIUM: 2500,     // 20-50 chars  
  LONG: 3500,       // 50-100 chars
  VERY_LONG: 4500,  // 100-150 chars
  MAX: 6000         // > 150 chars
};
