// =============================================================================
// Valores em dinheiro: leitura de células e conversão para centavos.
// =============================================================================

/**
 * Converte o conteúdo de uma célula de valor para centavos inteiros.
 * Aceita número (12.5) ou texto no formato brasileiro ("R$ 1.234,56",
 * "-12,5", "1234"). Devolve null se a célula estiver vazia e NaN se houver
 * algo que não é número.
 */
export function lerCentavos(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? paraCentavos(valor) : Number.NaN;
  }
  if (typeof valor === 'string') {
    let t = valor.replace(/R\$/giu, '').replace(/\s+/gu, '');
    if (t === '') return null;
    // Formato brasileiro: ponto = milhar, vírgula = decimal.
    if (t.includes(',')) t = t.replace(/\./gu, '').replace(',', '.');
    if (!/^[-+]?\d+(\.\d+)?$/.test(t)) return Number.NaN;
    return paraCentavos(Number(t));
  }
  return Number.NaN;
}

/**
 * Reais → centavos, arredondando certo. `1.005 * 100` dá 100.49999... em
 * ponto flutuante; o toFixed(6) remove esse "lixo" antes de arredondar.
 */
export function paraCentavos(reais: number): number {
  return Math.round(Number((reais * 100).toFixed(6)));
}

/** Centavos → reais (número). Só para gravar em planilha/CSV. */
export function centavosParaReais(centavos: number): number {
  return centavos / 100;
}
