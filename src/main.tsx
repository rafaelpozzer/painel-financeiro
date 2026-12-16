// Ponto de entrada do app: monta o React na <div id="raiz">.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './ui/App';
import { ProvedorApp } from './ui/estado/AppEstado';
import { iniciarTema } from './ui/tema';

iniciarTema();

// Se um pedaço do app (carregado sob demanda) não existir mais no servidor —
// versão nova publicada com o app aberto — recarrega para pegar a versão atual.
window.addEventListener('vite:preloadError', () => location.reload());

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProvedorApp>
      <App />
    </ProvedorApp>
  </StrictMode>,
);
