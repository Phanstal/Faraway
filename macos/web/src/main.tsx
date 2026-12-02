import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initialSurface } from './surface';
import './base.css';
import './design.css';
import './native.css';

// Set before the first paint so the surface-specific rules apply immediately and
// no frame flashes the other two surfaces.
document.body.dataset.surface = initialSurface();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
