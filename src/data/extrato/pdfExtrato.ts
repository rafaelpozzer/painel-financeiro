// =============================================================================
// Extrato em PDF → transações, a partir das LINHAS DE TEXTO do PDF.
//
// A extração do texto (biblioteca pdf.js) fica em lerPdf.ts; aqui só há regras
// puras sobre o texto, para poder testar. PDF não tem estrutura de tabela, então
// é uma leitura "de melhor esforço" — a tela de conferência mostra tudo antes
// de lançar. Regras:
// - Uma transação é uma linha com DATA ("05/12", "05/12/2026", "05 DEZ") e um
//   VALOR com vírgula e 2 casas ("1.234,56"). Linhas sem data usam a última
//   data vista (extratos que agrupam várias compras sob um dia).
// - Se a linha tem dois valores (valor e saldo), vale o primeiro.
// - Sinal: "-", "D", "( )" = saiu; "+", "C" = entrou. Se o documento NÃO tem
//   nenhum valor negativo explícito (típico de fatura de cartão), valores sem
//   sinal são saídas, exceto descrições como "pagamento recebido", "estorno".
// - Linhas de saldo, total, limite e resumo são ignoradas.
// =============================================================================

import { anoCompleto, dataIso, semAcento, type ExtratoLido, type LinhaExtrato } from './tipos';
import { lerValorExtrato } from './valorExtrato';

const MESES: Record<string, number> = {
  jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6,
  jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12,
};

// Valor em formato brasileiro, com sinal/R$/D/C opcionais em volta.
const RE_VALOR = /(?:[-+]\s?)?(?:R\$\s?)?[-+]?\d{1,3}(?:\.\d{3})*,\d{2}(?:\s?[-+DC](?![A-Za-zÀ-ú]))?/g;
// Data no começo da linha.
const RE_DATA_NUM = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?!\d)/;
const RE_DATA_MES = /^(\d{1,2})\s?(?:de\s)?([a-z]{3})[a-z]*\.?(?:\s?(?:de\s)?(\d{4}))?\b/i;

const IGNORAR = /\b(saldo|total|subtotal|limite|resumo|pagamento minimo|valor minimo|encargos? (financeiros )?(maximos|previstos)|cet\b|taxa de juros|melhor dia|vencimento|proxima fatura|fatura anterior)\b/;
const ENTRADA_SEM_SINAL = /pagamento (recebido|efetuado)|estorno|credito|recebid|deposito|reembolso|devolucao|cashback|salario/;

/** Ano mais provável do documento (o mais citado em datas "dd/mm/aaaa" ou palavras "2026"). */
function anoDoDocumento(linhas: string[], hoje: string): number {
  const contagem = new Map<number, number>();
  for (const l of linhas) {
    for (const m of l.matchAll(/\b(20\d{2})\b/g)) {
      const a = Number(m[1]);
      contagem.set(a, (contagem.get(a) ?? 0) + 1);
    }
  }
  let melhor = Number(hoje.slice(0, 4));
  let max = 0;
  for (const [a, n] of contagem) {
    if (n > max || (n === max && a > melhor)) [melhor, max] = [a, n];
  }
  return melhor;
}

interface DataLida {
  iso: string;
  resto: string; // texto depois da data
}

function lerDataNoInicio(linha: string, ano: number, mesFim: string): DataLida | null {
  let m = RE_DATA_NUM.exec(linha);
  let dia: number, mes: number, a: number | null;
  if (m) {
    [dia, mes] = [Number(m[1]), Number(m[2])];
    a = m[3] ? anoCompleto(Number(m[3])) : null;
  } else {
    m = RE_DATA_MES.exec(linha);
    const mesNome = m ? MESES[semAcento(m[2]!).slice(0, 3)] : undefined;
    if (!m || !mesNome) return null;
    [dia, mes] = [Number(m[1]), mesNome];
    a = m[3] ? Number(m[3]) : null;
  }
  // Sem ano: usa o do documento; um mês depois do fim do documento é do ano anterior
  // (fatura de janeiro com compras de dezembro).
  if (a === null) {
    a = ano;
    const candidato = `${a}-${String(mes).padStart(2, '0')}`;
    if (candidato > mesFim) a -= 1;
  }
  const iso = dataIso(a, mes, dia);
  return iso ? { iso, resto: linha.slice(m[0].length).trim() } : null;
}

/**
 * Converte as linhas de texto de um PDF em transações.
 * @param hoje "AAAA-MM-DD" (para adivinhar o ano quando o PDF não diz)
 */
export function lerLinhasPdf(linhas: string[], hoje: string, nomeArquivo = ''): ExtratoLido {
  const textoTodo = semAcento(linhas.join(' '));
  const ano = anoDoDocumento(linhas, hoje);
  // Último mês que pode aparecer: o mês de hoje, se o documento é deste ano; senão dezembro.
  const mesFim = ano === Number(hoje.slice(0, 4)) ? hoje.slice(0, 7) : `${ano}-12`;

  interface Bruta {
    data: string;
    descricao: string;
    centavos: number;
    explicito: boolean;
  }
  const brutas: Bruta[] = [];
  let ultimaData: string | null = null;

  for (const original of linhas) {
    const linha = original.replace(/\s+/g, ' ').trim();
    if (!linha) continue;
    const d = lerDataNoInicio(linha, ano, mesFim);
    let resto = linha;
    if (d) {
      ultimaData = d.iso;
      resto = d.resto;
    }
    const valores = [...resto.matchAll(RE_VALOR)];
    if (!valores.length || !ultimaData) continue;
    const primeiro = valores[0]!;
    // Descrição = o que vem antes do primeiro valor (sem a hora "14:32").
    let descricao = resto.slice(0, primeiro.index).replace(/^\d{2}:\d{2}(:\d{2})?\s*/, '').replace(/[-–|]+\s*$/, '').trim();
    if (!descricao) descricao = resto.slice(primeiro.index! + primeiro[0].length).replace(RE_VALOR, '').trim();
    if (!descricao || IGNORAR.test(semAcento(descricao))) continue;
    // Sem data na própria linha, só aceita se tiver texto de verdade (evita totais soltos).
    if (!d && !/[a-z]{3}/i.test(descricao)) continue;
    const v = lerValorExtrato(primeiro[0]);
    if (!v || v.centavos === 0) continue;
    brutas.push({ data: ultimaData, descricao, centavos: v.centavos, explicito: v.sinalExplicito });
  }

  const temNegativo = brutas.some((b) => b.explicito && b.centavos < 0);
  // Só o cabeçalho típico de fatura conta (uma linha "PAGAMENTO FATURA" num extrato de conta, não).
  const ehCartao = /fatura (do|de) cartao|cartao de credito|limite (total|disponivel)/.test(textoTodo) || /fatura|cart[aã]o/i.test(nomeArquivo);
  const resultado: LinhaExtrato[] = brutas.map((b) => {
    let centavos = b.centavos;
    if (!b.explicito && !temNegativo) {
      // Documento sem sinais (fatura): sem sinal = gasto, salvo créditos óbvios.
      centavos = ENTRADA_SEM_SINAL.test(semAcento(b.descricao)) ? Math.abs(centavos) : -Math.abs(centavos);
    }
    return { data: b.data, descricao: b.descricao, valorCentavos: centavos };
  });

  const avisos: string[] = [];
  if (resultado.length === 0) {
    avisos.push('Não encontrei transações neste PDF. Se for um PDF escaneado (foto), use o OFX ou CSV do banco.');
  } else {
    avisos.push('PDF é lido "de melhor esforço": confira datas, valores e se é entrada ou saída antes de adicionar.');
  }
  return { formato: 'PDF', linhas: resultado, avisos, ehCartao };
}
