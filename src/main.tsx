import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { startCloudSync } from './services/cloudSync';
import { setUpPress } from './services/press';
import './index.css';

// Register Workbox service worker for 100% offline basement-gym reliability
registerSW({ immediate: true });
setUpPress();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// The first screen comes first. After that the app saves itself to the own Nextcloud, if Klarheit is connected.
setTimeout(startCloudSync, 1500);
