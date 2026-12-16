// =============================================================================
// Organizar o que existe no app: categorias, contas do patrimônio, regras do
// extrato, metas e edição de vários lançamentos de uma vez.
// Todas as funções são puras: recebem os dados e devolvem os dados novos.
// =============================================================================

import { reclassificar, removerLancamentos, tiposDeFluxo } from './edicao';
import { trocarCategoriaNosRecorrentes } from './recorrentes';
import { chaveDe, textoLimpo } from './texto';
import type { Categoria, Chave, DadosApp, Meta, RegraExtrato } from './tipos';

const novoId = (prefixo: string) => `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function categoria(dados: DadosApp, chave: Chave): Categoria {
  const c = dados.categorias.find((x) => x.chave === chave);
  if (!c) throw new Error('Categoria não encontrada.');
  return c;
}

// ---------------------------------------------------------------------------
// Vários lançamentos de uma vez
// ---------------------------------------------------------------------------

/** Troca a categoria (Fluxo) de vários lançamentos. */
export function trocarCategoriaEmLote(dados: DadosApp, ids: readonly string[], categoriaChave: Chave, agora: string): DadosApp {
  const c = categoria(dados, categoriaChave);
  const alvo = new Set(ids);
  if (!dados.lancamentos.some((l) => alvo.has(l.id))) return dados;
  const lancamentos = dados.lancamentos.map((l) => (alvo.has(l.id) ? { ...l, fluxo: c.nome } : l));
  return { ...dados, lancamentos: reclassificar(lancamentos, dados.categorias), alteradoEm: agora };
}

/** Apaga vários lançamentos (os da planilha não voltam ao reimportar). */
export const apagarEmLote = removerLancamentos;

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

/** Quantos lançamentos usam cada categoria. */
export function usoDasCategorias(dados: DadosApp): Map<Chave, number> {
  const uso = new Map<Chave, number>();
  for (const l of dados.lancamentos) if (l.categoriaChave) uso.set(l.categoriaChave, (uso.get(l.categoriaChave) ?? 0) + 1);
  return uso;
}

/** Troca a chave da categoria em tudo que aponta para ela (regras, recorrentes). */
function trocarReferencias(dados: DadosApp, de: Chave, para: Chave): Pick<DadosApp, 'regrasExtrato' | 'recorrentes'> {
  return {
    regrasExtrato: dados.regrasExtrato?.map((r) => (r.categoriaChave === de ? { ...r, categoriaChave: para } : r)),
    recorrentes: trocarCategoriaNosRecorrentes(dados.recorrentes, de, para),
  };
}

/**
 * Renomeia uma categoria; os lançamentos dela passam a usar o nome novo.
 * Obs.: se você reimportar a planilha antiga, o nome antigo volta como
 * categoria nova (vazia), porque a planilha ainda usa esse nome.
 */
export function renomearCategoria(dados: DadosApp, chave: Chave, novoNome: string, agora: string): DadosApp {
  categoria(dados, chave);
  const nome = textoLimpo(novoNome);
  if (!nome) throw new Error('Informe o nome.');
  const nova = chaveDe(nome);
  if (nova !== chave && dados.categorias.some((x) => x.chave === nova)) throw new Error(`Já existe a categoria "${nome}".`);
  const categorias = dados.categorias.map((x) => (x.chave === chave ? { ...x, chave: nova, nome } : x));
  const lancamentos = dados.lancamentos.map((l) => (l.categoriaChave === chave ? { ...l, fluxo: nome } : l));
  return {
    ...dados,
    ...trocarReferencias(dados, chave, nova),
    categorias,
    lancamentos: reclassificar(lancamentos, categorias),
    alteradoEm: agora,
  };
}

/** Muda o tipo de fluxo (ex.: "Academia" de Lazer para Necessidades básicas). */
export function mudarTipoCategoria(dados: DadosApp, chave: Chave, tipoChave: Chave, agora: string): DadosApp {
  categoria(dados, chave);
  const tipo = tiposDeFluxo(dados.categorias).find((t) => t.chave === tipoChave);
  if (!tipo) throw new Error('Tipo de fluxo não encontrado.');
  const categorias = dados.categorias.map((x) =>
    x.chave === chave ? { ...x, tipoChave: tipo.chave, tipoNome: tipo.nome, classificacao: tipo.classificacao } : x,
  );
  return { ...dados, categorias, lancamentos: reclassificar(dados.lancamentos, categorias), alteradoEm: agora };
}

/** Arquiva (some das listas de escolha) ou desarquiva. O histórico continua contando. */
export function arquivarCategoria(dados: DadosApp, chave: Chave, arquivada: boolean, agora: string): DadosApp {
  categoria(dados, chave);
  const categorias = dados.categorias.map((x) => {
    if (x.chave !== chave) return x;
    const { arquivada: _a, ...resto } = x;
    return arquivada ? { ...resto, arquivada: true } : resto;
  });
  return { ...dados, categorias, alteradoEm: agora };
}

/**
 * Apaga uma categoria. Se ela tem lançamentos, é preciso dizer para qual
 * categoria eles vão (`moverPara`).
 */
export function apagarCategoria(dados: DadosApp, chave: Chave, agora: string, moverPara?: Chave): DadosApp {
  categoria(dados, chave);
  const usados = dados.lancamentos.filter((l) => l.categoriaChave === chave).length;
  let lancamentos = dados.lancamentos;
  let refs: Pick<DadosApp, 'regrasExtrato' | 'recorrentes'> = { regrasExtrato: dados.regrasExtrato, recorrentes: dados.recorrentes };
  if (moverPara) {
    if (moverPara === chave) throw new Error('Escolha outra categoria.');
    const destino = categoria(dados, moverPara);
    lancamentos = lancamentos.map((l) => (l.categoriaChave === chave ? { ...l, fluxo: destino.nome } : l));
    refs = trocarReferencias(dados, chave, moverPara);
  } else if (usados > 0) {
    throw new Error(`Esta categoria tem ${usados} lançamento(s). Escolha para qual categoria eles vão.`);
  } else {
    refs = {
      regrasExtrato: dados.regrasExtrato?.filter((r) => r.categoriaChave !== chave),
      recorrentes: dados.recorrentes?.filter((r) => r.categoriaChave !== chave),
    };
  }
  const categorias = dados.categorias.filter((x) => x.chave !== chave);
  return { ...dados, ...refs, categorias, lancamentos: reclassificar(lancamentos, categorias), alteradoEm: agora };
}

/** Categorias para escolher num lançamento novo (sem as arquivadas). */
export function categoriasAtivas(categorias: readonly Categoria[]): Categoria[] {
  return categorias.filter((c) => !c.arquivada);
}

// ---------------------------------------------------------------------------
// Contas do patrimônio
// ---------------------------------------------------------------------------

function conta(dados: DadosApp, chave: Chave) {
  const c = dados.contas.find((x) => x.chave === chave);
  if (!c) throw new Error('Conta não encontrada.');
  return c;
}

/** Renomeia a conta (os saldos de todos os meses vão junto). */
export function renomearConta(dados: DadosApp, chave: Chave, novoNome: string, agora: string): DadosApp {
  conta(dados, chave);
  const nome = textoLimpo(novoNome);
  if (!nome) throw new Error('Informe o nome.');
  const nova = chaveDe(nome);
  if (nova !== chave && dados.contas.some((x) => x.chave === nova)) throw new Error(`Já existe a conta "${nome}".`);
  const trocar = <T>(r: Record<Chave, T>): Record<Chave, T> =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k === chave ? nova : k, v]));
  return {
    ...dados,
    contas: dados.contas.map((x) => (x.chave === chave ? { ...x, chave: nova, nome } : x)),
    patrimonio: dados.patrimonio.map((s) => ({ ...s, saldosCentavos: trocar(s.saldosCentavos) })),
    metas: dados.metas?.map((m) => ({ ...m, contas: m.contas.map((c) => (c === chave ? nova : c)) })),
    alteradoEm: agora,
  };
}

/** Arquiva (conta encerrada: some do formulário, os saldos antigos ficam) ou desarquiva. */
export function arquivarConta(dados: DadosApp, chave: Chave, arquivada: boolean, agora: string): DadosApp {
  conta(dados, chave);
  return {
    ...dados,
    contas: dados.contas.map((x) => {
      if (x.chave !== chave) return x;
      const { arquivada: _a, ...resto } = x;
      return arquivada ? { ...resto, arquivada: true } : resto;
    }),
    alteradoEm: agora,
  };
}

/** Meses em que a conta tem saldo preenchido. */
export function mesesComSaldo(dados: DadosApp, chave: Chave): number {
  return dados.patrimonio.filter((s) => s.saldosCentavos[chave] !== null && s.saldosCentavos[chave] !== undefined).length;
}

/** Apaga uma conta SEM saldos lançados (com saldos, arquive). */
export function apagarConta(dados: DadosApp, chave: Chave, agora: string): DadosApp {
  conta(dados, chave);
  const n = mesesComSaldo(dados, chave);
  if (n > 0) throw new Error(`Esta conta tem saldo em ${n} mês(es). Arquive em vez de apagar, para não mudar o patrimônio desses meses.`);
  return {
    ...dados,
    contas: dados.contas.filter((x) => x.chave !== chave).map((c, i) => ({ ...c, ordem: i })),
    metas: dados.metas?.map((m) => ({ ...m, contas: m.contas.filter((c) => c !== chave) })),
    alteradoEm: agora,
  };
}

// ---------------------------------------------------------------------------
// Regras do extrato
// ---------------------------------------------------------------------------

/** Cria uma regra "descrição contém X → categoria". Repetir o mesmo texto troca a categoria. */
export function salvarRegra(dados: DadosApp, contem: string, categoriaChave: Chave, agora: string): DadosApp {
  const texto = textoLimpo(contem);
  if (texto.length < 2) throw new Error('Escreva pelo menos 2 letras do texto que aparece no extrato.');
  categoria(dados, categoriaChave);
  const lista = dados.regrasExtrato ?? [];
  const igual = lista.find((r) => chaveDe(r.contem) === chaveDe(texto));
  const regrasExtrato: RegraExtrato[] = igual
    ? lista.map((r) => (r === igual ? { ...r, contem: texto, categoriaChave } : r))
    : [...lista, { id: novoId('G'), contem: texto, categoriaChave }];
  return { ...dados, regrasExtrato, alteradoEm: agora };
}

export function apagarRegra(dados: DadosApp, id: string, agora: string): DadosApp {
  return { ...dados, regrasExtrato: (dados.regrasExtrato ?? []).filter((r) => r.id !== id), alteradoEm: agora };
}

// ---------------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------------

export function salvarMeta(dados: DadosApp, meta: Omit<Meta, 'id'>, agora: string, id?: string): DadosApp {
  const nome = textoLimpo(meta.nome);
  if (!nome) throw new Error('Dê um nome para a meta (ex.: Reserva de emergência).');
  if (!meta.contas.length) throw new Error('Escolha pelo menos uma conta que conta para a meta.');
  if (meta.contas.some((c) => !dados.contas.some((x) => x.chave === c))) throw new Error('Conta não encontrada.');
  const alvoOk = meta.alvo.tipo === 'valor' ? Number.isFinite(meta.alvo.centavos) && meta.alvo.centavos > 0 : Number.isFinite(meta.alvo.meses) && meta.alvo.meses > 0;
  if (!alvoOk) throw new Error('Informe um alvo maior que zero.');
  const limpa: Meta = {
    id: id ?? novoId('M'),
    nome,
    contas: [...meta.contas],
    alvo: meta.alvo.tipo === 'valor' ? { tipo: 'valor', centavos: Math.round(meta.alvo.centavos) } : { tipo: 'meses', meses: meta.alvo.meses },
  };
  const lista = dados.metas ?? [];
  if (id && !lista.some((m) => m.id === id)) throw new Error('Meta não encontrada.');
  const metas = id ? lista.map((m) => (m.id === id ? limpa : m)) : [...lista, limpa];
  return { ...dados, metas, alteradoEm: agora };
}

export function apagarMeta(dados: DadosApp, id: string, agora: string): DadosApp {
  return { ...dados, metas: (dados.metas ?? []).filter((m) => m.id !== id), alteradoEm: agora };
}
