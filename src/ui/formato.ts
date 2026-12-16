// =============================================================================
// Formatação para exibir: moeda brasileira, porcentagens e datas.
// =============================================================================

import { lerValorDigitado } from '../data/valores';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const PCT = (casas: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: casas, maximumFractionDigits: casas });
const NUM1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Texto mostrado no lugar dos valores quando o "olho" está fechado. */
export const OCULTO = 'R$ ••••';

/** Centavos → "R$ 1.234,56". */
export function moeda(centavos: number, ocultar = false): string {
  if (ocultar) return OCULTO;
  return BRL.format(centavos / 100);
}

/** Centavos → "R$ 7,6 mil" / "R$ 1,2 mi" (eixos de gráfico). */
export function moedaCompacta(centavos: number, ocultar = false): string {
  if (ocultar) return '•••';
  const reais = centavos / 100;
  const abs = Math.abs(reais);
  if (abs >= 1_000_000) return `R$ ${NUM1.format(reais / 1_000_000)} mi`;
  if (abs >= 1_000) return `R$ ${NUM1.format(reais / 1_000)} mil`;
  return `R$ ${Math.round(reais)}`;
}

/** 0,382 → "38,2%". */
export function percentual(fracao: number | null, casas = 1): string {
  return fracao === null || !Number.isFinite(fracao) ? '—' : PCT(casas).format(fracao);
}

/** −0,031 → "−3,1 p.p." */
export function pontosPercentuais(delta: number): string {
  const sinal = delta > 0 ? '+' : delta < 0 ? '−' : '';
  return `${sinal}${NUM1.format(Math.abs(delta) * 100)} p.p.`;
}

/** "2026-03-14" → "14/03/2026" */
export function dataBr(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Data/hora ISO → "16/12/2026 às 14:05" (no fuso do aparelho). */
export function dataHoraBr(isoCompleto: string): string {
  const d = new Date(isoCompleto);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} às ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Data de hoje no fuso do aparelho, "AAAA-MM-DD". */
export function hojeIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * "R$ 1.234,56" digitado → centavos. "1.500" = mil e quinhentos; vazio ou
 * inválido = undefined. As regras ficam em src/data/valores.ts (lerValorDigitado).
 */
export function lerReaisDigitados(texto: string): number | undefined {
  return lerValorDigitado(texto);
}

/** Centavos → texto para preencher um campo de valor: 150000 → "1.500,00". */
export function centavosParaCampo(centavos: number | undefined): string {
  if (centavos === undefined) return '';
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(centavos / 100);
}

/** Fração → texto de campo de porcentagem: 0,125 → "12,5". */
export function fracaoParaCampo(fracao: number): string {
  return NUM1.format(fracao * 100).replace(/,0$/, '');
}

/** "12,5" digitado → 0,125. Inválido → undefined. */
export function lerPercentualDigitado(texto: string): number | undefined {
  const t = texto.trim().replace('%', '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  return Number(t) / 100;
}
