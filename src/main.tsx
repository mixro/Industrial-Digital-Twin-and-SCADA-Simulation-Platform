import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import './index.css';
import { router } from '@/app/router/router';
import { usePlant } from '@/store/plantStore';
import { SimulationSource } from '@/services/data-source/SimulationSource';
import { applyTheme } from '@/app/theme';
import { registerServiceWorker } from '@/app/pwa';

if (localStorage.getItem('scada.reduceMotion') === '1') document.documentElement.classList.add('reduce-motion');
applyTheme();
registerServiceWorker();

// Connect the UI to the plant through the data-source seam.
usePlant.getState().init(new SimulationSource());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
