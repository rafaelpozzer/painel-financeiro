// Configuração do Vite (servidor de desenvolvimento e build).
// - base: './' faz o app funcionar em qualquer subpasta (ex.: GitHub Pages).
// - VitePWA: gera o manifesto (app instalável) e o service worker, que guarda
//   TODOS os arquivos do app no aparelho para funcionar offline. Os dados da
//   planilha nunca passam pelo service worker: ficam no IndexedDB.
import { createHash } from 'node:crypto';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Política de segurança (CSP) no app publicado: o navegador só deixa o app
 * carregar arquivos dele mesmo e BLOQUEIA qualquer envio para outro site
 * (connect-src 'self'). É a garantia, no próprio navegador, de que os dados
 * não saem do aparelho. O script inline do tema entra pelo hash dele.
 * Só no build: o servidor de desenvolvimento precisa de scripts inline.
 */
function politicaDeSeguranca(): Plugin {
  return {
    name: 'politica-de-seguranca',
    apply: 'build',
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`,
      );
      const csp = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`,
        "style-src 'self' 'unsafe-inline'", // gráficos e larguras de barras usam style=""
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
      ].join('; ');
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    politicaDeSeguranca(),
    VitePWA({
      // Nova versão publicada → o app mostra "Atualizar" (src/ui/componentes/AvisoAtualizacao).
      // Trocar sozinho no meio do uso quebrava importar/backup na primeira abertura.
      registerType: 'prompt',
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
        // Guarda tudo, inclusive o leitor de planilhas (carregado sob demanda),
        // o leitor de PDF (pdf.js e o worker .mjs) e o modelo .xlsx usado no
        // backup: tudo funciona sem internet.
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,webmanifest,xlsx}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Nada de cache em tempo de execução: o app não acessa a internet.
        runtimeCaching: [],
      },
    }),
  ],
});
