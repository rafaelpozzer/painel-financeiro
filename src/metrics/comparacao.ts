// =============================================================================
// Variação entre dois valores (período atual × comparação).
// =============================================================================

export interface Variacao {
  atual: number;
  anterior: number;
  delta: number;           // atual − anterior (centavos)
  pct: number | null;      // delta ÷ |anterior|; null se anterior = 0
}

export function variacao(atual: number, anterior: number): Variacao {
  const delta = atual - anterior;
  return { atual, anterior, delta, pct: anterior === 0 ? null : delta / Math.abs(anterior) };
}

/** Divisão segura: null quando o denominador é zero. */
export function razao(numerador: number, denominador: number): number | null {
  return denominador === 0 ? null : numerador / denominador;
}
