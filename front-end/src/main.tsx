import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/app/mantine-styles-public';
import App from '@/App';
import { AppProviders } from '@/AppProviders';
import '@/styles/fonts.css';
import '@/index.css';
import '@/styles/aura.css';
import '@/styles/motion.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
);
