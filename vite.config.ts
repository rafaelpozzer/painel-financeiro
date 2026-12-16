// Configuração do Vite (servidor de desenvolvimento e build).
// base: './' faz o app funcionar em qualquer subpasta (ex.: GitHub Pages).
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
