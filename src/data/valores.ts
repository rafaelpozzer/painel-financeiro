// =============================================================================
// Valores em dinheiro: leitura de células/textos e conversão para centavos.
//
// Regra única para texto digitado (no app) ou texto vindo de uma célula:
// - "R$" e espaços são ignorados; sinal "-" ou "+" no começo é aceito.
// - Com vírgula E ponto, o ÚLTIMO dos dois é o separador decimal e o outro é
//   o de milhar: "1.234,56" (Brasil) e "1,234.56" (EUA) valem 1234,56.
// - Só vírgula: uma vírgula = decimal ("12,5" → 12,50). Várias vírgulas só
//   valem como milhar bem formado ("1,234,567"); "1,2,3" é recusado.
// - Só ponto: com EXATAMENTE 3 dígitos depois (e grupos bem formados) é
//   milhar, como se escreve no Brasil: "1.500" → 1500,00 e "10.000" →
//   10000,00. Com 1 ou 2 dígitos depois é decimal: "1.5" → 1,50 e
//   "1.25" → 1,25. "1.23.4" é recusado.
// - Qualquer outra coisa ("1e3", "0x10", "abc") é recusada.
// =============================================================================

/** Grupos de milhar bem formados: "1", "12", "123", "1.234", "12.345.678"... */
function milharValido(inteiro: string, separador: '.' | ','): boolean {
  const s = separador === '.' ? '\\.' : ',';
  return new RegExp(`^\\d{1,3}(${s}\\d{3})+$`).test(inteiro);
}

/**
 * Converte um texto de número (formato brasileiro ou americano) para número
 * em reais, SEM arredondar. Devolve undefined se o texto não for um número
 * válido ou estiver vazio.
 *
 * @param pontoSempreDecimal use true para números pequenos com casas
 *   decimais, como a cotação do dólar ("5.123" = 5,123 e não 5123).
 */
export function lerNumeroTexto(texto: string, pontoSempreDecimal = false): number | undefined {
  // Tira "R$" e espaços (inclusive o espaço "não separável" que o Excel usa).
  let t = texto.replace(/R\$/giu, '').replace(/[\s  ]+/gu, '');
  if (t === '') return undefined;

  let sinal = 1;
  if (t[0] === '-' || t[0] === '+') {
    if (t[0] === '-') sinal = -1;
    t = t.slice(1);
  }
  // Daqui para frente só dígitos, ponto e vírgula; precisa começar e terminar com dígito.
  if (!/^\d[\d.,]*$/.test(t) || !/\d$/.test(t)) return undefined;

  const ultimoPonto = t.lastIndexOf('.');
  const ultimaVirgula = t.lastIndexOf(',');
  let inteiro: string;
  let decimais = '';

  if (ultimoPonto >= 0 && ultimaVirgula >= 0) {
    // Os dois: o último é o decimal; o outro é o milhar.
    const decimal = ultimoPonto > ultimaVirgula ? '.' : ',';
    const milhar = decimal === '.' ? ',' : '.';
    const pos = Math.max(ultimoPonto, ultimaVirgula);
    inteiro = t.slice(0, pos);
    decimais = t.slice(pos + 1);
    if (decimais.includes(decimal) || decimais.includes(milhar)) return undefined;
    if (inteiro.includes(decimal) || !milharValido(inteiro, milhar)) return undefined;
    inteiro = inteiro.split(milhar).join('');
  } else if (ultimaVirgula >= 0) {
    // Só vírgula.
    const partes = t.split(',');
    if (partes.length === 2) {
      [inteiro, decimais] = [partes[0]!, partes[1]!];
    } else if (milharValido(t, ',')) {
      inteiro = partes.join('');
    } else {
      return undefined;
    }
  } else if (ultimoPonto >= 0) {
    // Só ponto.
    const partes = t.split('.');
    if (partes.length === 2 && (pontoSempreDecimal || partes[1]!.length !== 3)) {
      [inteiro, decimais] = [partes[0]!, partes[1]!];
    } else if (milharValido(t, '.')) {
      inteiro = partes.join('');
    } else {
      return undefined;
    }
  } else {
    inteiro = t;
  }

  if (!/^\d+$/.test(inteiro) || !/^\d*$/.test(decimais)) return undefined;
  const n = Number(decimais ? `${inteiro}.${decimais}` : inteiro);
  return Number.isFinite(n) ? sinal * n : undefined;
}

/**
 * Valor digitado pelo usuário (ou texto de célula) → centavos inteiros.
 * "R$ 1.234,56" → 123456; "1.500" → 150000; "12,5" → 1250; "-20,00" → -2000.
 * Vazio ou inválido → undefined.
 */
export function lerValorDigitado(texto: string): number | undefined {
  const n = lerNumeroTexto(texto);
  // "|| 0" troca o -0 (de "-0,00") por 0.
  return n === undefined ? undefined : paraCentavos(n) || 0;
}

/**
 * Converte o conteúdo de uma célula de valor para centavos inteiros.
 * Aceita número (12.5) ou texto (veja as regras no topo do arquivo).
 * Devolve null se a célula estiver vazia e NaN se houver algo que não é número.
 * Células NUMÉRICAS ficam como estão (12.5 é 12,50): a regra do milhar só
 * vale para texto.
 */
export function lerCentavos(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? paraCentavos(valor) : Number.NaN;
  }
  if (typeof valor === 'string') {
    if (valor.replace(/R\$/giu, '').trim() === '') return null;
    return lerValorDigitado(valor) ?? Number.NaN;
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
