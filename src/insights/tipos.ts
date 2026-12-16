// =============================================================================
// Tipos dos insights (tela Análise).
//
// Uma REGRA é uma função pura `(ctx) => Insight | null`. Ela devolve `null`
// quando não há dados suficientes ou quando não há nada a dizer.
// =============================================================================

import type { FiltroLancamentos } from '../metrics/filtros';
import type { Periodo } from '../metrics/periodo';
import type { Base } from '../metrics/totais';

/** Gravidade; é o 1º critério de ordenação: alerta > atenção > positivo > info. */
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
  /**
   * Impacto em centavos, para ORDENAR os cards de mesma gravidade (pelo valor
   * absoluto). Para ficar comparável entre regras, fluxos são expressos em
   * R$ POR MÊS (ex.: gasto acima da meta ÷ meses do período; custo mensal
   * das assinaturas; tendência mensal da renda extra). Exceções, cada uma
   * documentada na sua regra: um lançamento isolado (lancamentosAnomalos)
   * usa o valor do próprio lançamento.
   */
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
