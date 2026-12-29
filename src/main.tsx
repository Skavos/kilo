import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startUpdates } from './services/appUpdate';
import { startCloudSync } from './services/cloudSync';
import { setUpPress } from './services/press';
import './index.css';

startUpdates();
setUpPress();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// The first screen comes first. After that the app saves itself to the own Nextcloud, if Klarheit is connected.
setTimeout(startCloudSync, 1500);
