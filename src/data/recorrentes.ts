// =============================================================================
// Lançamentos recorrentes (aluguel, assinaturas, salário...).
//
// Regra do aviso: a partir do dia escolhido de cada mês, o recorrente fica
// PENDENTE naquele mês até você resolver — lançando (com o valor que quiser)
// ou pulando. Se você ficar dias ou meses sem abrir o app, os meses que
// passaram continuam pendentes: nada some sozinho e nada é lançado sozinho.
// =============================================================================

import { diasNoMes, mesDe, somarMeses } from './datas';
import { adicionarLancamentos } from './edicao';
import { textoLimpo } from './texto';
import type { Chave, DadosApp, FormaPagamento, Recorrente } from './tipos';

/** Um aviso: o recorrente `id` ainda não foi resolvido no mês `mes`. */
export interface Pendente {
  recorrente: Recorrente;
  mes: string;   // "AAAA-MM"
  data: string;  // dia em que vence naquele mês
}

/** Data do recorrente num mês (dia 31 em fevereiro vira o último dia). */
export function dataNoMes(r: Pick<Recorrente, 'dia'>, mes: string): string {
  const dia = Math.min(r.dia, diasNoMes(mes));
  return `${mes}-${String(dia).padStart(2, '0')}`;
}

/** Avisos em aberto até hoje, do mais antigo para o mais novo. */
export function pendentes(recorrentes: readonly Recorrente[] | undefined, hoje: string): Pendente[] {
  const lista: Pendente[] = [];
  const mesHoje = mesDe(hoje);
  for (const r of recorrentes ?? []) {
    if (!r.ativo) continue;
    const resolvidos = new Set(r.resolvidos);
    for (let m = r.inicio; m <= mesHoje; m = somarMeses(m, 1)) {
      const data = dataNoMes(r, m);
      if (data <= hoje && !resolvidos.has(m)) lista.push({ recorrente: r, mes: m, data });
    }
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data) || a.recorrente.descricao.localeCompare(b.recorrente.descricao));
}

export interface DadosRecorrente {
  descricao: string;
  valorCentavos: number;
  categoriaChave: Chave;
  dia: number;
  formaPagamento?: FormaPagamento | null;
  ativo?: boolean;
}

function validar(dados: DadosApp, d: DadosRecorrente): void {
  if (!textoLimpo(d.descricao)) throw new Error('Informe a descrição (ex.: Aluguel, Netflix).');
  if (!Number.isFinite(d.valorCentavos) || d.valorCentavos <= 0) throw new Error('Informe um valor maior que zero.');
  if (!dados.categorias.some((c) => c.chave === d.categoriaChave)) throw new Error('Escolha a categoria.');
  if (!Number.isInteger(d.dia) || d.dia < 1 || d.dia > 31) throw new Error('O dia deve ser de 1 a 31.');
}

/**
 * Cria (sem id) ou altera (com id) um recorrente.
 * @param inicio primeiro mês que gera aviso (ao criar). Padrão: o mês de hoje.
 */
export function salvarRecorrente(
  dados: DadosApp,
  d: DadosRecorrente,
  agora: string,
  id?: string,
  inicio: string = mesDe(agora.slice(0, 10)),
): DadosApp {
  validar(dados, d);
  const campos = {
    descricao: textoLimpo(d.descricao),
    valorCentavos: Math.round(d.valorCentavos),
    categoriaChave: d.categoriaChave,
    dia: d.dia,
    ativo: d.ativo ?? true,
    ...(d.formaPagamento ? { formaPagamento: d.formaPagamento } : {}),
  };
  const lista = dados.recorrentes ?? [];
  let recorrentes: Recorrente[];
  if (id) {
    if (!lista.some((r) => r.id === id)) throw new Error('Recorrente não encontrado.');
    recorrentes = lista.map((r) => {
      if (r.id !== id) return r;
      const { formaPagamento: _f, ...resto } = r;
      return { ...resto, ...campos };
    });
  } else {
    const novo: Recorrente = { id: `R-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, ...campos, inicio, resolvidos: [] };
    recorrentes = [...lista, novo];
  }
  return { ...dados, recorrentes, alteradoEm: agora };
}

export function apagarRecorrente(dados: DadosApp, id: string, agora: string): DadosApp {
  return { ...dados, recorrentes: (dados.recorrentes ?? []).filter((r) => r.id !== id), alteradoEm: agora };
}

function marcarResolvido(dados: DadosApp, id: string, mes: string): DadosApp {
  return {
    ...dados,
    recorrentes: (dados.recorrentes ?? []).map((r) =>
      r.id === id ? { ...r, resolvidos: [...new Set([...r.resolvidos, mes])].sort() } : r,
    ),
  };
}

/** "Não lançar este mês": o aviso some, nada é lançado. */
export function pularRecorrente(dados: DadosApp, id: string, mes: string, agora: string): DadosApp {
  return { ...marcarResolvido(dados, id, mes), alteradoEm: agora };
}

/** Lança o recorrente no mês (com o valor e a data confirmados) e some com o aviso. */
export function lancarRecorrente(
  dados: DadosApp,
  id: string,
  mes: string,
  confirmado: { valorCentavos: number; data: string },
  agora: string,
): DadosApp {
  const r = (dados.recorrentes ?? []).find((x) => x.id === id);
  if (!r) throw new Error('Recorrente não encontrado.');
  const categoria = dados.categorias.find((c) => c.chave === r.categoriaChave);
  if (!categoria) throw new Error(`A categoria de "${r.descricao}" não existe mais. Edite o recorrente.`);
  const { dados: comLancamento } = adicionarLancamentos(
    dados,
    [{ data: confirmado.data, valorCentavos: confirmado.valorCentavos, fluxo: categoria.nome, observacao: r.descricao, formaPagamento: r.formaPagamento ?? null }],
    agora,
  );
  return marcarResolvido(comLancamento, id, mes);
}

/** Troca a chave de categoria nos recorrentes (quando a categoria é renomeada/apagada). */
export function trocarCategoriaNosRecorrentes(recorrentes: readonly Recorrente[] | undefined, de: Chave, para: Chave): Recorrente[] | undefined {
  if (!recorrentes) return recorrentes;
  return recorrentes.map((r) => (r.categoriaChave === de ? { ...r, categoriaChave: para } : r));
}

