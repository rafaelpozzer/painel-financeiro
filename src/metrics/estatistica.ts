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

/** Mediana (valor do meio, depois de ordenar). null sem valores. */
export function mediana(valores: readonly number[]): number | null {
  if (valores.length === 0) return null;
  const v = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[meio]! : (v[meio - 1]! + v[meio]!) / 2;
}

/**
 * Desvio absoluto mediano (MAD): a mediana das distâncias até a mediana.
 * É uma medida de "espalhamento" que, ao contrário do desvio-padrão, não é
 * puxada por um único valor enorme. Multiplicado por 1,4826 fica comparável
 * ao desvio-padrão quando os dados são "normais".
 */
export function desvioAbsolutoMediano(valores: readonly number[]): number | null {
  const m = mediana(valores);
  if (m === null) return null;
  return mediana(valores.map((v) => Math.abs(v - m)));
}
