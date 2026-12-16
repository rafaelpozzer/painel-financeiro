// =============================================================================
// Gera os ícones do app (PNG) sem nenhuma biblioteca: desenha os pixels e
// monta o arquivo PNG à mão (zlib do próprio Node).
//
// Desenho: fundo verde-petróleo com três barras brancas subindo.
// Uso: node scripts/gerar-icones.ts   (grava em public/)
// =============================================================================

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const FUNDO = [0x0f, 0x76, 0x6e];
const BARRA = [0xff, 0xff, 0xff];

/** CRC-32 (exigido em cada bloco do PNG). */
const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloco(tipo: string, dados: Buffer): Buffer {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
}

/**
 * Desenha o ícone.
 * @param lado tamanho em pixels
 * @param cantos raio dos cantos (fração do lado); 0 = quadrado (maskable)
 * @param margem área livre ao redor do desenho (fração do lado)
 */
function desenhar(lado: number, cantos: number, margem: number): Buffer {
  const rgba = Buffer.alloc(lado * lado * 4);
  const r = cantos * lado;
  // Três barras (x0, largura, altura) em frações da área útil.
  const util = lado * (1 - 2 * margem);
  const barras = [
    { x: 0.14, h: 0.34 },
    { x: 0.41, h: 0.55 },
    { x: 0.68, h: 0.78 },
  ];
  const largura = 0.18;
  const base = 0.86;

  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      // Fora dos cantos arredondados → transparente.
      const dx = Math.max(r - x, x - (lado - 1 - r), 0);
      const dy = Math.max(r - y, y - (lado - 1 - r), 0);
      const dentro = r === 0 || dx * dx + dy * dy <= r * r;
      const i = (y * lado + x) * 4;
      if (!dentro) continue;
      // Coordenadas dentro da área útil (0–1).
      const u = (x - lado * margem) / util;
      const v = (y - lado * margem) / util;
      const naBarra = barras.some((b) => u >= b.x && u <= b.x + largura && v <= base && v >= base - b.h);
      const cor = naBarra ? BARRA : FUNDO;
      rgba[i] = cor[0]!;
      rgba[i + 1] = cor[1]!;
      rgba[i + 2] = cor[2]!;
      rgba[i + 3] = 255;
    }
  }

  // Cada linha do PNG começa com o byte de filtro (0 = nenhum).
  const linhas = Buffer.alloc(lado * (lado * 4 + 1));
  for (let y = 0; y < lado; y++) rgba.copy(linhas, y * (lado * 4 + 1) + 1, y * lado * 4, (y + 1) * lado * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lado, 0);
  ihdr.writeUInt32BE(lado, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', ihdr),
    bloco('IDAT', deflateSync(linhas, { level: 9 })),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public', { recursive: true });
const arquivos: [string, Buffer][] = [
  ['icone-192.png', desenhar(192, 0.22, 0.12)],
  ['icone-512.png', desenhar(512, 0.22, 0.12)],
  // "maskable": o sistema recorta o formato; o desenho fica na zona segura (80%).
  ['icone-maskable-512.png', desenhar(512, 0, 0.2)],
  ['apple-touch-icon.png', desenhar(180, 0, 0.14)],
  ['favicon-32.png', desenhar(32, 0.2, 0.08)],
];
for (const [nome, png] of arquivos) {
  writeFileSync(`public/${nome}`, png);
  console.log(`public/${nome} (${png.length} bytes)`);
}
