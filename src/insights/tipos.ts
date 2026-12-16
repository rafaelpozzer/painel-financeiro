// =============================================================================
// Tipos dos insights (tela Análise).
//
// Uma REGRA é uma função pura `(ctx) => Insight | null`. Ela devolve `null`
// quando não há dados suficientes ou quando não há nada a dizer.
// =============================================================================

import type { FiltroLancamentos } from '../metrics/filtros';
import type { Periodo } from '../metrics/periodo';
import type { Base } from '../metrics/totais';

/** Ordem de prioridade em caso de empate de impacto: alerta > atenção > positivo > info. */
export type Severidade = 'alerta' | 'atencao' | 'positivo' | 'info';

/**
 * Pedaço do texto. Valores ficam separados do texto para a tela formatar
 * (e esconder, quando o "olho" está fechado).
 */
export type Trecho =
  | string
  | { moeda: number }          // centavos
  | { pct: number }            // fração: 0,25 → 25%
  | { pp: number }             // diferença de frações: −0,03 → −3,0 p.p.
  | { numero: number; casas?: number };

export interface Insight {
  /** Nome da regra que gerou (estável, útil em testes). */
  id: string;
  titulo: string;
  /** Número em evidência no card (ex.: "18% da receita"). */
  destaque?: Trecho[];
  texto: Trecho[];
  severidade: Severidade;
  /** Impacto em R$ (centavos). A lista é ordenada pelo valor absoluto. */
  impacto: number;
  /** Se existir, o card ganha "Ver lançamentos ›" com este filtro. */
  filtro?: FiltroLancamentos;
}

export interface ContextoInsight {
  base: Base;
  /** Período escolhido no topo da tela. */
  periodo: Periodo;
  /** Período de comparação (null = sem comparação). */
  comparacao: Periodo | null;
  /** Data de hoje, "AAAA-MM-DD". */
  hoje: string;
}

export type Regra = (ctx: ContextoInsight) => Insight | null;
