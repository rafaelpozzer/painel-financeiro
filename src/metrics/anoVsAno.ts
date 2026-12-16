// =============================================================================
// Gráfico "ano × ano": jan–dez do ano escolhido sobreposto ao ano anterior,
// para uma métrica, um tipo de fluxo ou uma categoria.
// =============================================================================

import type { Chave } from '../data/tipos';
import { mesesComDados, totaisPorMes, type Base, type Totais } from './totais';

/** O que plotar. */
export type Seletor =
  | { tipo: 'metrica'; chave: 'receita' | 'gastos' | 'investido' | 'poupanca' }
  | { tipo: 'tipo'; chave: Chave }
  | { tipo: 'categoria'; chave: Chave };

export const NOMES_METRICAS = {
  receita: 'Receita',
  gastos: 'Gastos',
  investido: 'Investido',
  poupanca: 'Poupança',
} as const;

/** Lê, de um Totais, o valor que o seletor pede. */
export function valorDoSeletor(t: Totais, s: Seletor): number {
  if (s.tipo === 'metrica') return t[s.chave];
  if (s.tipo === 'tipo') return t.porTipo[s.chave] ?? 0;
  return t.porCategoria[s.chave] ?? 0;
}

export interface SerieAnual {
  ano: number;
  /** 12 valores (jan..dez); null nos meses fora do histórico (sem dado ainda). */
  valores: (number | null)[];
}

/**
 * Série de 12 meses de um ano. Meses antes do primeiro lançamento ou depois
 * do último ficam null (não são "zero", são "sem dado").
 */
export function serieAnual(base: Base, ano: number, s: Seletor): SerieAnual {
  const historico = mesesComDados(base);
  const [primeiro, ultimo] = [historico[0], historico[historico.length - 1]];
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
  const porMes = totaisPorMes(base, meses);
  return {
    ano,
    valores: meses.map((m) =>
      !primeiro || m < primeiro || m > ultimo! ? null : valorDoSeletor(porMes.get(m)!, s),
    ),
  };
}

/** O ano escolhido e o anterior, prontos para o gráfico de linhas. */
export function anoVsAno(base: Base, ano: number, s: Seletor): { atual: SerieAnual; anterior: SerieAnual } {
  return { atual: serieAnual(base, ano, s), anterior: serieAnual(base, ano - 1, s) };
}
