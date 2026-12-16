// =============================================================================
// Estatística simples usada pelas métricas e pelos insights.
// =============================================================================

export function soma(valores: readonly number[]): number {
  return valores.reduce((s, v) => s + v, 0);
}

export function media(valores: readonly number[]): number | null {
  return valores.length === 0 ? null : soma(valores) / valores.length;
}

/** Desvio-padrão AMOSTRAL (divide por n−1). null com menos de 2 valores. */
export function desvioPadrao(valores: readonly number[]): number | null {
  if (valores.length < 2) return null;
  const m = soma(valores) / valores.length;
  return Math.sqrt(soma(valores.map((v) => (v - m) ** 2)) / (valores.length - 1));
}

/**
 * Regressão linear simples y = a + b·x, com x = 0, 1, 2... (posição).
 * `inclinacao` é quanto o valor muda, em média, por passo (por mês).
 */
export function tendenciaLinear(valores: readonly number[]): { inclinacao: number; intercepto: number } | null {
  const n = valores.length;
  if (n < 2) return null;
  const mx = (n - 1) / 2;
  const my = soma(valores) / n;
  let num = 0;
  let den = 0;
  valores.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  const inclinacao = num / den;
  return { inclinacao, intercepto: my - inclinacao * mx };
}
