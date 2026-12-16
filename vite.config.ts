// Configuração do Vite (servidor de desenvolvimento e build).
// - base: './' faz o app funcionar em qualquer subpasta (ex.: GitHub Pages).
// - VitePWA: gera o manifesto (app instalável) e o service worker, que guarda
//   TODOS os arquivos do app no aparelho para funcionar offline. Os dados da
//   planilha nunca passam pelo service worker: ficam no IndexedDB.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate', // nova versão publicada → atualiza sozinho
      includeAssets: ['favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Painel Financeiro',
        short_name: 'Finanças',
        description: 'Painel da sua planilha de controle financeiro. Os dados nunca saem do aparelho.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f1f5f9',
        theme_color: '#0f766e',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Guarda tudo, inclusive o leitor de planilhas (carregado sob demanda)
        // e o modelo .xlsx usado no backup (funciona sem internet).
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,xlsx}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Nada de cache em tempo de execução: o app não acessa a internet.
        runtimeCaching: [],
      },
    }),
  ],
});
