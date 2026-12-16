// Ponto de entrada do app: monta o React na <div id="raiz">.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './ui/App';
import { ProvedorApp } from './ui/estado/AppEstado';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProvedorApp>
      <App />
    </ProvedorApp>
  </StrictMode>,
);
