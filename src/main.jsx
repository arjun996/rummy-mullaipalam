import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Smoothly dismiss the loading-only splash screen once the app finishes loading
function dismissLoadingSplash() {
  const splash = document.getElementById('app-loading-splash');
  if (!splash) return;
  const elapsed = Date.now() - (window.__SPLASH_START_TIME || Date.now());
  const minDisplayMs = 1100;
  const delay = Math.max(0, minDisplayMs - elapsed);
  setTimeout(() => {
    splash.classList.add('splash-hidden');
    setTimeout(() => splash.remove(), 450);
  }, delay);
}

if (document.readyState === 'complete') {
  dismissLoadingSplash();
} else {
  window.addEventListener('load', dismissLoadingSplash, { once: true });
}
