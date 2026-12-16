// =============================================================================
// Edição dos dados no app e mescla com a planilha.
//
// O app é o "dono" dos dados (DadosApp). A planilha serve para trazer o
// histórico e pode ser importada de novo a qualquer momento (MESCLA):
//
// - Cada lançamento que veio da planilha guarda uma IMPRESSÃO DIGITAL:
//   data | valor | fluxo | observação | nº da ocorrência (para dois
//   lançamentos idênticos no mesmo arquivo serem diferentes).
// - Ao reimportar, só entra o que tem impressão nova. O que já está no app
//   (mesmo que você tenha editado) e o que você APAGOU no app não voltam.
// - Lançamentos criados no app nunca são mexidos pela importação. Se você
//   lançar a mesma coisa no app e no Excel, ela aparece duas vezes.
// - Categorias: as novas da planilha são acrescentadas; as do app ficam.
// - Patrimônio: meses editados no app têm prioridade; os outros são
//   atualizados pela planilha.
// - Orçamento: vem da planilha (as metas editadas no app ficam nas
//   preferências e continuam valendo por cima).
//
// Todas as funções aqui são PURAS: recebem os dados e devolvem dados novos.
// =============================================================================

import { lerData, mesDe } from './datas';
import { calcularRiqueza, CHAVE_SEM_CATEGORIA } from './normalizar';
import { chaveDe, textoLimpo } from './texto';
import type { Categoria, Chave, DadosApp, DadosImportados, Lancamento, SnapshotPatrimonio } from './tipos';

// ---------------------------------------------------------------------------
// Impressão digital e migração
// ---------------------------------------------------------------------------

function base(l: Pick<Lancamento, 'data' | 'valorCentavos' | 'fluxo' | 'observacao'>): string {
  return `${l.data}|${l.valorCentavos}|${chaveDe(l.fluxo)}|${chaveDe(l.observacao)}`;
}

/** Impressões de uma lista de lançamentos, na ordem (com nº de ocorrência). */
export function impressoes(lancamentos: readonly Lancamento[]): string[] {
  const vistos = new Map<string, number>();
  return lancamentos.map((l) => {
    const b = base(l);
    const n = (vistos.get(b) ?? 0) + 1;
    vistos.set(b, n);
    return `${b}#${n}`;
  });
}

function ordenar(lancamentos: Lancamento[]): Lancamento[] {
  return lancamentos.sort((a, b) => a.data.localeCompare(b.data) || a.linha - b.linha || a.id.localeCompare(b.id));
}

/** Converte dados antigos (só importados) para o formato do app. */
export function migrar(dados: DadosImportados | DadosApp): DadosApp {
  if ((dados as DadosApp).versao === 2) return dados as DadosApp;
  const imp = impressoes(dados.lancamentos);
  return {
    ...dados,
    versao: 2,
    lancamentos: dados.lancamentos.map((l, i) => ({ ...l, origem: l.origem ?? imp[i] })),
    ignorados: [],
    ultimoBackup: null,
    alteradoEm: null,
  };
}

// ---------------------------------------------------------------------------
// Classificação pelos dados da TabDespesas
// ---------------------------------------------------------------------------

/** Recalcula categoria/tipo/classificação de cada lançamento pelo Fluxo. */
export function reclassificar(lancamentos: readonly Lancamento[], categorias: readonly Categoria[]): Lancamento[] {
  const porChave = new Map(categorias.map((c) => [c.chave, c]));
  return lancamentos.map((l) => {
    const c = porChave.get(chaveDe(l.fluxo));
    const novo = c
      ? { categoriaChave: c.chave, tipoChave: c.tipoChave, classificacao: c.classificacao }
      : { categoriaChave: null, tipoChave: CHAVE_SEM_CATEGORIA, classificacao: 'Sem categoria' as const };
    return l.categoriaChave === novo.categoriaChave && l.tipoChave === novo.tipoChave && l.classificacao === novo.classificacao
      ? l
      : { ...l, ...novo };
  });
}

// ---------------------------------------------------------------------------
// Mescla da importação
// ---------------------------------------------------------------------------

export interface ResumoMescla {
  primeiraImportacao: boolean;
  lancamentosNovos: number;
  lancamentosJaNoApp: number;
  /** Linhas da planilha que você apagou ou editou no app (continuam de fora). */
  lancamentosIgnorados: number;
  categoriasNovas: string[];
  mesesPatrimonioNovos: number;
  mesesPatrimonioAtualizados: number;
  /** Meses editados no app que a planilha não sobrescreveu. */
  mesesPatrimonioMantidos: number;
}

export function mesclarImportacao(
  atual: DadosApp | null,
  novo: DadosImportados,
  agora: string,
): { dados: DadosApp; mescla: ResumoMescla } {
  const imp = impressoes(novo.lancamentos);
  const importados = novo.lancamentos.map((l, i) => ({ ...l, id: `P:${imp[i]}`, origem: imp[i] }));

  if (!atual) {
    const dados: DadosApp = {
      ...novo,
      lancamentos: importados,
      versao: 2,
      ignorados: [],
      ultimoBackup: null,
      alteradoEm: agora,
    };
    return {
      dados,
      mescla: {
        primeiraImportacao: true,
        lancamentosNovos: importados.length,
        lancamentosJaNoApp: 0,
        lancamentosIgnorados: 0,
        categoriasNovas: [],
        mesesPatrimonioNovos: novo.patrimonio.length,
        mesesPatrimonioAtualizados: 0,
        mesesPatrimonioMantidos: 0,
      },
    };
  }

  // Categorias: as do app + as novas da planilha.
  const chavesCat = new Set(atual.categorias.map((c) => c.chave));
  const categoriasNovas = novo.categorias.filter((c) => !chavesCat.has(c.chave));
  const categorias = [...atual.categorias, ...categoriasNovas];

  // Lançamentos: só entra impressão nova.
  const jaNoApp = new Set(atual.lancamentos.map((l) => l.origem).filter((o): o is string => !!o));
  const ignorados = new Set(atual.ignorados);
  let jaExistiam = 0;
  let foramIgnorados = 0;
  const entram: Lancamento[] = [];
  for (const l of importados) {
    if (jaNoApp.has(l.origem!)) jaExistiam++;
    else if (ignorados.has(l.origem!)) foramIgnorados++;
    else entram.push(l);
  }
  const lancamentos = ordenar(reclassificar([...atual.lancamentos, ...entram], categorias));

  // Contas: as do app + as novas da planilha.
  const chavesConta = new Set(atual.contas.map((c) => c.chave));
  const contas = [...atual.contas, ...novo.contas.filter((c) => !chavesConta.has(c.chave))].map((c, i) => ({ ...c, ordem: i }));

  // Patrimônio: editado no app vence; o resto a planilha atualiza.
  const porMes = new Map(atual.patrimonio.map((s) => [s.mes, s]));
  let novos = 0;
  let atualizados = 0;
  let mantidos = 0;
  for (const s of novo.patrimonio) {
    const existente = porMes.get(s.mes);
    if (!existente) {
      porMes.set(s.mes, s);
      novos++;
    } else if (existente.editadoNoApp) {
      mantidos++;
    } else {
      if (JSON.stringify(existente) !== JSON.stringify(s)) atualizados++;
      porMes.set(s.mes, s);
    }
  }
  const patrimonio = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes));

  return {
    dados: {
      ...atual,
      categorias,
      lancamentos,
      contas,
      patrimonio,
      orcamento: novo.orcamento ?? atual.orcamento,
      resumo: novo.resumo,
      alteradoEm: agora,
    },
    mescla: {
      primeiraImportacao: false,
      lancamentosNovos: entram.length,
      lancamentosJaNoApp: jaExistiam,
      lancamentosIgnorados: foramIgnorados,
      categoriasNovas: categoriasNovas.map((c) => c.nome),
      mesesPatrimonioNovos: novos,
      mesesPatrimonioAtualizados: atualizados,
      mesesPatrimonioMantidos: mantidos,
    },
  };
}

// ---------------------------------------------------------------------------
// Lançamentos
// ---------------------------------------------------------------------------

/** O que o formulário de lançamento envia. */
export interface DadosLancamento {
  data: string;           // "AAAA-MM-DD"
  valorCentavos: number;  // negativo = estorno/ajuste
  fluxo: string;          // nome da categoria
  observacao: string;
}

/** Confere o formulário. Devolve a lista de problemas (vazia = ok). */
export function validarLancamento(d: DadosLancamento, categorias: readonly Categoria[]): string[] {
  const erros: string[] = [];
  if (!lerData(d.data)) erros.push('Informe uma data válida.');
  if (!Number.isFinite(d.valorCentavos) || d.valorCentavos === 0) erros.push('Informe um valor diferente de zero.');
  if (!textoLimpo(d.fluxo)) erros.push('Escolha a categoria (Fluxo).');
  else if (!categorias.some((c) => c.chave === chaveDe(d.fluxo))) erros.push(`A categoria "${textoLimpo(d.fluxo)}" não existe.`);
  return erros;
}

/**
 * Cria (sem `id`) ou altera (com `id`) um lançamento.
 * Um lançamento alterado continua com a `origem`: a planilha não o traz de volta.
 */
export function salvarLancamento(
  dados: DadosApp,
  d: DadosLancamento,
  agora: string,
  id?: string,
  novoId: () => string = () => `A-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
): DadosApp {
  const erros = validarLancamento(d, dados.categorias);
  if (erros.length) throw new Error(erros.join(' '));
  const campos = {
    data: d.data,
    mes: mesDe(d.data),
    valorCentavos: Math.round(d.valorCentavos),
    fluxo: dados.categorias.find((c) => c.chave === chaveDe(d.fluxo))!.nome,
    observacao: textoLimpo(d.observacao),
  };
  let lancamentos: Lancamento[];
  if (id) {
    if (!dados.lancamentos.some((l) => l.id === id)) throw new Error('Lançamento não encontrado.');
    lancamentos = dados.lancamentos.map((l) => (l.id === id ? { ...l, ...campos } : l));
  } else {
    const novo: Lancamento = {
      id: novoId(),
      linha: 0,
      ...campos,
      categoriaChave: null,
      tipoChave: CHAVE_SEM_CATEGORIA,
      classificacao: 'Sem categoria',
    };
    lancamentos = [...dados.lancamentos, novo];
  }
  return { ...dados, lancamentos: ordenar(reclassificar(lancamentos, dados.categorias)), alteradoEm: agora };
}

/** Apaga um lançamento. Se veio da planilha, a reimportação não o traz de volta. */
export function apagarLancamento(dados: DadosApp, id: string, agora: string): DadosApp {
  const alvo = dados.lancamentos.find((l) => l.id === id);
  if (!alvo) return dados;
  return {
    ...dados,
    lancamentos: dados.lancamentos.filter((l) => l.id !== id),
    ignorados: alvo.origem ? [...dados.ignorados, alvo.origem] : dados.ignorados,
    alteradoEm: agora,
  };
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

/** Tipos de fluxo existentes (para criar categoria dentro de um deles). */
export function tiposDeFluxo(categorias: readonly Categoria[]): { chave: Chave; nome: string; classificacao: Categoria['classificacao'] }[] {
  const vistos = new Map<Chave, { chave: Chave; nome: string; classificacao: Categoria['classificacao'] }>();
  for (const c of categorias) {
    if (!vistos.has(c.tipoChave)) vistos.set(c.tipoChave, { chave: c.tipoChave, nome: c.tipoNome, classificacao: c.classificacao });
  }
  return [...vistos.values()];
}

/** Cria uma categoria nova dentro de um tipo de fluxo existente. */
export function criarCategoria(dados: DadosApp, nome: string, tipoChave: Chave, agora: string): DadosApp {
  const limpo = textoLimpo(nome);
  if (!limpo) throw new Error('Informe o nome da categoria.');
  if (dados.categorias.some((c) => c.chave === chaveDe(limpo))) throw new Error(`Já existe a categoria "${limpo}".`);
  const tipo = tiposDeFluxo(dados.categorias).find((t) => t.chave === tipoChave);
  if (!tipo) throw new Error('Escolha um tipo de fluxo existente.');
  const categoria: Categoria = {
    chave: chaveDe(limpo),
    nome: limpo,
    descricao: '',
    tipoChave: tipo.chave,
    tipoNome: tipo.nome,
    classificacao: tipo.classificacao,
    ordem: Math.max(0, ...dados.categorias.map((c) => c.ordem)) + 1,
    criadaNoApp: true,
  };
  // Ordem da planilha: a nova fica junto das outras do mesmo tipo.
  const ultimaDoTipo = dados.categorias.map((c) => c.tipoChave).lastIndexOf(tipo.chave);
  const categorias = [...dados.categorias];
  categorias.splice(ultimaDoTipo + 1, 0, categoria);
  // Lançamentos "Sem categoria" com esse Fluxo passam a contar.
  return { ...dados, categorias, lancamentos: reclassificar(dados.lancamentos, categorias), alteradoEm: agora };
}

// ---------------------------------------------------------------------------
// Patrimônio
// ---------------------------------------------------------------------------

/** Grava (cria ou substitui) os saldos de um mês. USD em centavos de dólar. */
export function salvarPatrimonio(
  dados: DadosApp,
  mes: string,
  saldosCentavos: Record<Chave, number | null>,
  cotacaoUsd: number | null,
  agora: string,
): DadosApp {
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mês inválido.');
  if (cotacaoUsd !== null && !(cotacaoUsd > 0)) throw new Error('A cotação do dólar deve ser maior que zero.');
  const saldos = Object.fromEntries(dados.contas.map((c) => [c.chave, saldosCentavos[c.chave] ?? null]));
  const existente = dados.patrimonio.find((s) => s.mes === mes);
  const snap: SnapshotPatrimonio = {
    linha: existente?.linha ?? 0,
    mes,
    saldosCentavos: saldos,
    cotacaoUsd,
    riquezaCentavos: calcularRiqueza(dados.contas, saldos, cotacaoUsd),
    editadoNoApp: true,
  };
  const patrimonio = [...dados.patrimonio.filter((s) => s.mes !== mes), snap].sort((a, b) => a.mes.localeCompare(b.mes));
  return { ...dados, patrimonio, alteradoEm: agora };
}

/** Remove um mês do patrimônio. */
export function apagarPatrimonio(dados: DadosApp, mes: string, agora: string): DadosApp {
  return { ...dados, patrimonio: dados.patrimonio.filter((s) => s.mes !== mes), alteradoEm: agora };
}

/**
 * Saldos para pré-preencher o formulário: os do mês pedido ou, se ele ainda
 * não tem dado (não existe ou está todo zerado, como as linhas prontas do
 * modelo), os do último mês com dado antes dele.
 */
export function saldosSugeridos(dados: DadosApp, mes: string): { saldos: Record<Chave, number | null>; cotacao: number | null; existe: boolean } {
  const doMes = dados.patrimonio.find((s) => s.mes === mes && s.riquezaCentavos !== null);
  const anterior = [...dados.patrimonio].reverse().find((s) => s.mes < mes && s.riquezaCentavos !== null);
  const fonte = doMes ?? anterior;
  return { saldos: { ...(fonte?.saldosCentavos ?? {}) }, cotacao: fonte?.cotacaoUsd ?? null, existe: !!doMes };
}

/** Categorias mais usadas nos últimos lançamentos (atalhos do formulário). */
export function categoriasFrequentes(dados: DadosApp, quantidade = 6, ultimos = 60): Categoria[] {
  // Contagem e posição do uso mais recente (desempate: usada por último vem antes).
  const contagem = new Map<Chave, { n: number; ultimo: number }>();
  dados.lancamentos.slice(-ultimos).forEach((l, i) => {
    if (!l.categoriaChave) return;
    const atual = contagem.get(l.categoriaChave);
    contagem.set(l.categoriaChave, { n: (atual?.n ?? 0) + 1, ultimo: i });
  });
  return [...contagem.entries()]
    .sort((a, b) => b[1].n - a[1].n || b[1].ultimo - a[1].ultimo)
    .slice(0, quantidade)
    .map(([k]) => dados.categorias.find((c) => c.chave === k))
    .filter((c): c is Categoria => !!c);
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

/**
 * Hora de lembrar do backup? Sim quando há alterações feitas depois do último
 * backup e esse backup (ou a primeira alteração sem backup) tem mais de `dias`.
 */
export function backupPendente(dados: Pick<DadosApp, 'alteradoEm' | 'ultimoBackup'>, agora: string, dias = 7): boolean {
  if (!dados.alteradoEm) return false;
  if (dados.ultimoBackup && dados.ultimoBackup >= dados.alteradoEm) return false;
  const referencia = dados.ultimoBackup ?? dados.alteradoEm;
  return Date.parse(agora) - Date.parse(referencia) > dias * 24 * 60 * 60 * 1000;
}
