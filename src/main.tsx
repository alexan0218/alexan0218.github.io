import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './index.css';
import { App } from './App';
import { STATUS_H } from './os/store/windows';

// One source of truth for the status bar height: CSS reads it from here.
document.documentElement.style.setProperty('--status-h', `${STATUS_H}px`);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
