import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';
import { keepOfflineCopy } from './offline.ts';
import { load, tidy } from './store/drawer.ts';

void load().then(tidy).catch(() => undefined);
keepOfflineCopy();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
