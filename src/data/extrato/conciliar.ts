// =============================================================================
// Do extrato para lançamentos: sugere a categoria de cada linha, desmarca as
// que já foram lançadas e o pagamento de fatura, e converte o sinal.
//
// Sinal no app: o valor do lançamento é POSITIVO no sentido normal da
// categoria (gasto em categoria de gasto, receita em categoria de receita).
// Então:
//   categoria de Receita  → valor = valor do extrato  (entrou = +)
//   qualquer outra        → valor = -valor do extrato (saiu = +; um
//                            estorno que entrou fica negativo, como a planilha)
// =============================================================================

import type { DadosLancamento } from '../edicao';
import { chaveDe } from '../texto';
import type { Categoria, Chave, FormaPagamento, Lancamento, RegraExtrato } from '../tipos';
import { semAcento, type LinhaExtrato } from './tipos';


export type MotivoSugestao = 'regra' | 'historico' | 'padrao' | 'fatura';
export type MotivoDesmarcada = 'repetida' | 'fatura';

/** Uma linha do extrato pronta para a tela de conferência. */
export interface ItemConferencia {
  linha: LinhaExtrato;
  /** Categoria sugerida (chave). */
  categoriaChave: Chave;
  /** De onde veio a sugestão. */
  sugestao: MotivoSugestao;
  /** Vai ser adicionada? */
  marcada: boolean;
  /** Por que veio desmarcada. */
  desmarcada?: MotivoDesmarcada;
  /** Se repetida: o lançamento que já existe. */
  parecida?: { data: string; fluxo: string };
}

/**
 * Descrição → chave para lembrar categorias: sem acento, sem números e sem
 * símbolos. "UBER *TRIP 1234" e "Uber Trip 9876" viram "uber trip".
 */
export function chaveDescricao(descricao: string): string {
  return semAcento(descricao)
    .replace(/\d+/g, ' ')
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Primeira palavra útil (para "IFOOD *LOJA A" ≈ "IFOOD *LOJA B"). */
function primeiraPalavra(chave: string): string {
  const p = chave.split(' ').find((x) => x.length >= 4 && !/^(pix|compra|pagamento|pagto|transf|transferencia|debito|credito|enviado|recebido|com|cartao)$/.test(x));
  return p ?? '';
}

/** Pagamento da fatura do cartão (no extrato da conta) ou pagamento recebido (na fatura). */
export function ehPagamentoDeFatura(descricao: string): boolean {
  const d = semAcento(descricao);
  return /pagamento.{0,20}fatura|pgto.{0,12}fat|fatura.{0,20}cart|pag(amento|to)?\.? (de |do )?cart(ao)?\b|pagamento recebido|pagamento efetuado|deb(ito)? autom.{0,10}fatura/.test(d);
}

/** true se um lançamento é "dinheiro que entrou". */
function entrou(l: Pick<Lancamento, 'classificacao' | 'valorCentavos'>): boolean {
  return l.classificacao === 'Receita' ? l.valorCentavos > 0 : l.valorCentavos < 0;
}

/** Valor que o lançamento terá, dada a categoria escolhida. */
export function valorDoLancamento(linha: LinhaExtrato, categoria: Pick<Categoria, 'classificacao'>): number {
  return categoria.classificacao === 'Receita' ? linha.valorCentavos : -linha.valorCentavos;
}

/** Valor "como no extrato" de um lançamento (+ entrou, - saiu). */
function valorComoExtrato(l: Lancamento): number {
  return l.classificacao === 'Receita' ? l.valorCentavos : -l.valorCentavos;
}

function diasEntre(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

/** Categoria padrão quando não há histórico: "Outros…" do lado certo, ou a primeira. */
export function categoriaPadrao(categorias: readonly Categoria[], entrada: boolean): Categoria | undefined {
  const ativas = categorias.filter((c) => !c.arquivada);
  const doLado = ativas.filter((c) => (entrada ? c.classificacao === 'Receita' : c.classificacao === 'Despesa'));
  return doLado.find((c) => c.chave.startsWith('outros')) ?? doLado[0] ?? ativas[0];
}

/**
 * Regra que vale para a descrição: a de texto MAIS LONGO que aparece nela
 * ("uber eats" ganha de "uber"). Sem acento e sem diferenciar maiúsculas.
 */
export function regraQueVale(descricao: string, regras: readonly RegraExtrato[]): RegraExtrato | undefined {
  const d = semAcento(descricao);
  return regras
    .filter((r) => d.includes(semAcento(r.contem)))
    .sort((a, b) => b.contem.length - a.contem.length)[0];
}

/**
 * Monta a lista de conferência.
 * @param lancamentos os que já existem no app (histórico e repetidas)
 */
export function prepararConferencia(
  linhas: readonly LinhaExtrato[],
  categorias: readonly Categoria[],
  lancamentos: readonly Lancamento[],
  regras: readonly RegraExtrato[] = [],
): ItemConferencia[] {
  // Só sugere categorias em uso (arquivadas ficam de fora).
  const porChave = new Map(categorias.filter((c) => !c.arquivada).map((c) => [c.chave, c]));

  // Memória: descrição (e primeira palavra) + lado → categoria mais usada.
  const memoria = new Map<string, Map<Chave, number>>();
  const lembrar = (k: string, cat: Chave) => {
    if (!k) return;
    const m = memoria.get(k) ?? new Map<Chave, number>();
    m.set(cat, (m.get(cat) ?? 0) + 1);
    memoria.set(k, m);
  };
  for (const l of lancamentos) {
    if (!l.categoriaChave || !porChave.has(l.categoriaChave) || !l.observacao) continue;
    const lado = entrou(l) ? '+' : '-';
    const k = chaveDescricao(l.observacao);
    lembrar(`${lado}${k}`, l.categoriaChave);
    lembrar(`${lado}~${primeiraPalavra(k)}`, l.categoriaChave);
  }
  const maisUsada = (k: string): Chave | undefined => {
    const m = memoria.get(k);
    if (!m) return undefined;
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  };

  const cartao = porChave.get(chaveDe('Cartão de Crédito'));
  // Lançamentos já existentes, para achar repetidas (cada um "casa" com uma linha só).
  const livres = lancamentos.map((l) => ({ l, usado: false }));

  return linhas.map((linha) => {
    const entrada = linha.valorCentavos > 0;
    const lado = entrada ? '+' : '-';
    const k = chaveDescricao(linha.descricao);
    let categoriaChave: Chave | undefined;
    let sugestao: MotivoSugestao = 'historico';
    const item: Partial<ItemConferencia> = {};

    if (ehPagamentoDeFatura(linha.descricao)) {
      sugestao = 'fatura';
      categoriaChave = (!entrada && cartao ? cartao : categoriaPadrao(categorias, entrada))?.chave;
      item.marcada = false;
      item.desmarcada = 'fatura';
    } else {
      const regra = regraQueVale(linha.descricao, regras);
      if (regra && porChave.has(regra.categoriaChave)) {
        categoriaChave = regra.categoriaChave;
        sugestao = 'regra';
      } else {
        categoriaChave = maisUsada(`${lado}${k}`) ?? maisUsada(`${lado}~${primeiraPalavra(k)}`);
      }
      if (!categoriaChave) {
        sugestao = 'padrao';
        categoriaChave = categoriaPadrao(categorias, entrada)?.chave;
      }
    }

    // Já lançada? Mesmo valor, mesmo lado e data a até 2 dias.
    const igual = livres.find(
      (x) => !x.usado && valorComoExtrato(x.l) === linha.valorCentavos && diasEntre(x.l.data, linha.data) <= 2,
    );
    if (igual) {
      igual.usado = true;
      item.marcada = false;
      item.desmarcada = 'repetida';
      item.parecida = { data: igual.l.data, fluxo: igual.l.fluxo };
    }

    return {
      linha,
      categoriaChave: categoriaChave ?? '',
      sugestao,
      marcada: item.marcada ?? true,
      ...(item.desmarcada ? { desmarcada: item.desmarcada } : {}),
      ...(item.parecida ? { parecida: item.parecida } : {}),
    };
  });
}

/** Itens marcados → dados para gravar. Descrição do banco vai na observação. */
export function itensParaLancamentos(
  itens: readonly Pick<ItemConferencia, 'linha' | 'categoriaChave' | 'marcada'>[],
  categorias: readonly Categoria[],
  formaPagamento?: FormaPagamento,
): DadosLancamento[] {
  const porChave = new Map(categorias.map((c) => [c.chave, c]));
  return itens
    .filter((i) => i.marcada)
    .map((i) => {
      const c = porChave.get(i.categoriaChave);
      if (!c) throw new Error(`Escolha a categoria de "${i.linha.descricao}".`);
      return {
        data: i.linha.data,
        valorCentavos: valorDoLancamento(i.linha, c),
        fluxo: c.nome,
        observacao: i.linha.descricao,
        ...(formaPagamento ? { formaPagamento } : {}),
      };
    });
}
