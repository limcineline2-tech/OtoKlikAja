import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;
let isReloadingForSW = false;
let lastUpdateCheckAt = 0;

const UPDATE_CHECK_COOLDOWN_MS = 60_000;
const UPDATE_CHECK_INTERVAL_MS = 15 * 60_000;

const triggerReloadOnce = () => {
  if (isReloadingForSW) return;
  isReloadingForSW = true;
  window.dispatchEvent(new CustomEvent('pwa-updating'));
  window.setTimeout(() => {
    window.location.reload();
  }, 150);
};

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      triggerReloadOnce();
    }
  });

  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (updateSW) {
        void updateSW(true);
      } else {
        triggerReloadOnce();
      }
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = (force = false) => {
        if (!navigator.onLine) return;
        const now = Date.now();
        if (!force && now - lastUpdateCheckAt < UPDATE_CHECK_COOLDOWN_MS) return;
        lastUpdateCheckAt = now;
        void registration.update().catch(() => {
          // Abaikan error sementara saat jaringan tidak stabil
        });
      };

      checkForUpdate(true);
      window.setInterval(() => checkForUpdate(true), UPDATE_CHECK_INTERVAL_MS);
      window.addEventListener('focus', () => checkForUpdate(false));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate(false);
        }
      });
    },
  });
}

// Tier 1 Google Maps Platform quota defense for auto-provisioned key
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
