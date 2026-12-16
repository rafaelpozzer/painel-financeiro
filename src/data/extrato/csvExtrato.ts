// =============================================================================
// Leitura de extrato em CSV. Cada banco exporta de um jeito, então o arquivo
// é "adivinhado":
// - separador: ";" "," ou tabulação (o que mais aparece no início);
// - cabeçalho: a primeira linha (até a 20ª) com uma coluna de DATA e uma de
//   VALOR (ou colunas separadas de crédito e débito);
// - descrição: coluna "Descrição", "Histórico", "Lançamento", "title"...;
// - sinal: pelo próprio valor, por uma coluna "D/C", ou por colunas
//   separadas de crédito/débito.
// Fatura de cartão (ex.: Nubank "date,category,title,amount") mostra as
// compras como valor positivo: nesse caso os sinais são invertidos.
// =============================================================================

import { anoCompleto, dataIso, semAcento, type ExtratoLido, type LinhaExtrato } from './tipos';
import { lerValorExtrato } from './valorExtrato';

/** Quebra o texto em linhas e células, respeitando aspas ("a;b" é uma célula). */
export function dividirCsv(texto: string, sep: string): string[][] {
  const linhas: string[][] = [];
  let linha: string[] = [];
  let celula = '';
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          celula += '"';
          i++;
        } else aspas = false;
      } else celula += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) {
      linha.push(celula);
      celula = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(celula);
      linhas.push(linha);
      linha = [];
      celula = '';
    } else celula += c;
  }
  if (celula !== '' || linha.length) {
    linha.push(celula);
    linhas.push(linha);
  }
  return linhas.filter((l) => l.some((c) => c.trim() !== ''));
}

/** Escolhe o separador que mais aparece (fora de aspas) nas primeiras linhas. */
function escolherSeparador(texto: string): string {
  const amostra = texto.split(/\r?\n/).slice(0, 20).join('\n').replace(/"[^"]*"/g, '');
  const contar = (s: string) => amostra.split(s).length - 1;
  return [';', '\t', ','].reduce((melhor, s) => (contar(s) > contar(melhor) ? s : melhor), ';');
}

/** Datas que aparecem nos CSV: "05/12/2026", "05/12/26", "2026-12-05", "2026-12-05T10:00". */
export function lerDataExtrato(texto: string): string | null {
  const t = texto.trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(t);
  if (m) return dataIso(anoCompleto(Number(m[3])), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return dataIso(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

interface Colunas {
  data: number;
  descricao: number[];
  valor: number;
  credito: number;
  debito: number;
  dc: number; // coluna "D/C" ou "Tipo" com D/C
  ehCartao: boolean;
}

/** Procura as colunas pelo nome do cabeçalho. Devolve null se a linha não é cabeçalho. */
function acharColunas(cabecalho: string[]): Colunas | null {
  const nomes = cabecalho.map((c) => semAcento(c));
  const achar = (teste: (n: string) => boolean) => nomes.findIndex(teste);
  const data = achar((n) => /^(data|date|dt)\b/.test(n) && !/vencimento|compensa/.test(n));
  const valor = achar((n) => /\b(valor|amount|value|quantia)\b/.test(n) && !/saldo|dolar|us\$|usd/.test(n));
  const credito = achar((n) => /^(credito|entradas?)\b/.test(n) || n === 'valor credito');
  const debito = achar((n) => /^(debito|saidas?)\b/.test(n) || n === 'valor debito');
  const dc = achar((n) => /^(d\/c|c\/d|natureza|tipo)$/.test(n));
  if (data < 0 || (valor < 0 && (credito < 0 || debito < 0))) return null;

  // Descrição: a melhor coluna de texto; algumas faturas têm duas (ex.: "Lançamento" + "Categoria").
  const ordem = [/descri/, /historico/, /^title$/, /estabelecimento/, /lancamento/, /^memo$/, /detalhe/, /^nome$/];
  const descricao: number[] = [];
  for (const re of ordem) {
    const i = nomes.findIndex((n, j) => re.test(n) && j !== data && j !== valor);
    if (i >= 0 && !descricao.includes(i)) {
      descricao.push(i);
      break;
    }
  }
  const ehCartao = nomes.includes('title') || nomes.some((n) => /estabelecimento|parcela/.test(n));
  return { data, descricao, valor, credito, debito, dc, ehCartao };
}

/**
 * Lê um CSV de extrato.
 * @param nomeArquivo usado para reconhecer fatura de cartão ("fatura", "cartão", "card").
 */
export function lerCsvExtrato(texto: string, nomeArquivo = ''): ExtratoLido {
  const avisos: string[] = [];
  const tabela = dividirCsv(texto, escolherSeparador(texto));
  let inicio = -1;
  let col: Colunas | null = null;
  for (let i = 0; i < Math.min(tabela.length, 20); i++) {
    col = acharColunas(tabela[i]!);
    if (col) {
      inicio = i;
      break;
    }
  }
  if (!col) {
    return {
      formato: 'CSV',
      linhas: [],
      avisos: ['Não achei as colunas de data e valor neste CSV. O arquivo precisa ter um cabeçalho com "Data" e "Valor".'],
      ehCartao: false,
    };
  }

  const linhas: LinhaExtrato[] = [];
  let puladas = 0;
  for (let i = inicio + 1; i < tabela.length; i++) {
    const l = tabela[i]!;
    const data = lerDataExtrato(l[col.data] ?? '');
    const descricao = col.descricao.map((j) => (l[j] ?? '').trim()).filter(Boolean).join(' - ') || 'Sem descrição';
    if (!data) {
      puladas++;
      continue;
    }
    // Linhas de saldo não são transações.
    if (/^saldo|saldo (anterior|do dia|final|total|disponivel)|^s a l d o/.test(semAcento(descricao))) continue;

    let centavos: number | undefined;
    if (col.valor >= 0 && (l[col.valor] ?? '').trim() !== '') {
      const v = lerValorExtrato(l[col.valor]!);
      if (v) {
        centavos = v.centavos;
        const dc = col.dc >= 0 ? semAcento(l[col.dc] ?? '') : '';
        if (/^(d|debito)$/.test(dc)) centavos = -Math.abs(centavos);
        else if (/^(c|credito)$/.test(dc)) centavos = Math.abs(centavos);
      }
    } else if (col.credito >= 0 || col.debito >= 0) {
      const c = lerValorExtrato(l[col.credito] ?? '');
      const d = lerValorExtrato(l[col.debito] ?? '');
      if (c && c.centavos) centavos = Math.abs(c.centavos);
      else if (d && d.centavos) centavos = -Math.abs(d.centavos);
    }
    if (centavos === undefined || Number.isNaN(centavos)) {
      puladas++;
      continue;
    }
    if (centavos === 0) continue;
    linhas.push({ data, descricao, valorCentavos: centavos });
  }

  // Fatura de cartão: compras vêm positivas → vira para a convenção (negativo = saiu).
  const positivos = linhas.filter((l) => l.valorCentavos > 0).length;
  const nomeCartao = /fatura|cart[aã]o|card/i.test(nomeArquivo);
  const semColunaDeSinal = col.credito < 0 && col.dc < 0;
  const ehCartao =
    semColunaDeSinal && (col.ehCartao || nomeCartao || (linhas.length >= 5 && positivos / linhas.length > 0.8));
  if (ehCartao) for (const l of linhas) l.valorCentavos = -l.valorCentavos;

  if (puladas) avisos.push(`${puladas} linha(s) sem data ou valor legível foram puladas.`);
  if (linhas.length === 0) avisos.push('Nenhuma transação encontrada depois do cabeçalho.');
  return { formato: 'CSV', linhas, avisos, ehCartao };
}
