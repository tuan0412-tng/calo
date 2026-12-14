import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Font tự host (không gọi Google Fonts): có sẵn khi mất mạng, không chặn lần vẽ đầu.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import './styles/motion.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
