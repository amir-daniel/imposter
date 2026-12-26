import '@fontsource-variable/fredoka';
import '@fontsource-variable/rubik';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initMusic } from './lib/music';
import { preloadSounds } from './lib/sound';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

window.addEventListener('pointerdown', preloadSounds, { once: true });
initMusic();
