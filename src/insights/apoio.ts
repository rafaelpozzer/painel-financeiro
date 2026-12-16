// Funções de apoio usadas por várias regras de insight.
import { mesDe } from '../data/datas';
import type { Classificacao } from '../data/tipos';
import { mesesDoPeriodo, type Periodo } from '../metrics/periodo';
import { mesesComDados } from '../metrics/totais';
import type { ContextoInsight, Trecho } from './tipos';

/**
 * Converte um valor do período inteiro em "R$ por mês" (divide pelo número
 * de meses do período). Usado no `impacto` dos insights, para que um período
 * de 12 meses não pareça 12 vezes mais importante que um de 1 mês.
 */
export function porMes(valor: number, periodo: Periodo): number {
  const n = Math.max(1, mesesDoPeriodo(periodo).length);
  return Math.round(valor / n);
}

/** Primeira letra maiúscula ("março" → "Março"). */
export function maiuscula(texto: string): string {
  return texto ? texto[0]!.toUpperCase() + texto.slice(1) : texto;
}

/** Classificações que contam como gasto (igual ao resto do app). */
export const GASTOS: Classificacao[] = ['Despesa', 'Despesa Futura'];

export const NOMES_MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

// Atalhos para montar trechos de texto.
export const R = (centavos: number): Trecho => ({ moeda: Math.round(centavos) });
export const P = (fracao: number): Trecho => ({ pct: fracao });
export const PP = (delta: number): Trecho => ({ pp: delta });
export const N = (numero: number, casas = 0): Trecho => ({ numero, casas });

/**
 * Monta um texto com valores no meio:
 *   frase`Você gastou ${R(1000)} em ${'lazer'}.`
 * Strings entram como texto; os outros valores viram trechos formatáveis.
 */
export function frase(partes: TemplateStringsArray, ...valores: (Trecho | number)[]): Trecho[] {
  const saida: Trecho[] = [];
  partes.forEach((p, i) => {
    if (p) saida.push(p);
    if (i < valores.length) {
      const v = valores[i]!;
      saida.push(typeof v === 'number' ? String(v) : v);
    }
  });
  // Junta strings vizinhas (deixa o resultado mais fácil de ler e testar).
  return saida.reduce<Trecho[]>((acc, t) => {
    const ultimo = acc[acc.length - 1];
    if (typeof t === 'string' && typeof ultimo === 'string') acc[acc.length - 1] = ultimo + t;
    else acc.push(t);
    return acc;
  }, []);
}

/** Texto puro de um insight (sem formatação de moeda) — usado nos testes. */
export function textoSimples(trechos: Trecho[]): string {
  return trechos
    .map((t) => {
      if (typeof t === 'string') return t;
      if ('moeda' in t) return `R$${(t.moeda / 100).toFixed(2)}`;
      if ('pct' in t) return `${(t.pct * 100).toFixed(1)}%`;
      if ('pp' in t) return `${(t.pp * 100).toFixed(1)}pp`;
      return t.numero.toFixed(t.casas ?? 0);
    })
    .join('');
}

/** "2026-03-14" → "14/03" */
export function diaMes(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Mês do fim do período escolhido (o "mês em foco"). */
export function mesFoco(ctx: ContextoInsight): string {
  return mesDe(ctx.periodo.fim);
}

/** Meses com lançamentos que já terminaram (o mês de hoje fica de fora). */
export function mesesFechados(ctx: ContextoInsight): string[] {
  const atual = mesDe(ctx.hoje);
  return mesesComDados(ctx.base).filter((m) => m < atual);
}

/** Lista "A, B e C". */
export function listaNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes.join('');
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}
