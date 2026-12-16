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
// - Lançamentos da planilha que SUMIRAM do arquivo (apagados ou corrigidos
//   no Excel) não são apagados sozinhos: a mescla os lista
//   (sumiramDoArquivo / possiveisCorrecoes) e a tela oferece removerLancamentos().
// - Categorias que vieram da planilha seguem o arquivo (tipo, classificação,
//   descrição); as criadas no app ficam como estão.
// - Patrimônio: meses editados no app têm prioridade; meses apagados no app
//   não voltam (mesesIgnorados); os outros são atualizados pela planilha.
//   As contas seguem o cabeçalho do arquivo (uma conta renomeada no Excel
//   substitui a antiga, se a antiga não tiver mais saldo em nenhum mês).
// - Backup do app (arquivo com a cópia completa): mescla pelos ids, ou
//   restaurarBackup() para substituir tudo.
// - Orçamento: vem da planilha (as metas editadas no app ficam nas
//   preferências e continuam valendo por cima).
//
// Todas as funções aqui são PURAS: recebem os dados e devolvem dados novos.
// =============================================================================

import { diasNoMes, lerData, mesDe, somarMeses } from './datas';
import { calcularRiqueza, CHAVE_SEM_CATEGORIA } from './normalizar';
import { chaveDe, textoLimpo } from './texto';
import type { Categoria, Chave, DadosApp, DadosImportados, FormaPagamento, Lancamento, SnapshotPatrimonio } from './tipos';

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
  /** true = o arquivo era um backup do app e foi mesclado pelos ids (sem duplicar). */
  mescladoPorId: boolean;
  lancamentosNovos: number;
  lancamentosJaNoApp: number;
  /** Linhas da planilha que você apagou ou editou no app (continuam de fora). */
  lancamentosIgnorados: number;
  /**
   * Lançamentos que vieram da planilha, NÃO foram editados no app e não estão
   * mais no arquivo (apagados ou corrigidos no Excel). Não são apagados
   * sozinhos: a tela pode oferecer removerLancamentos() com os ids deles.
   */
  sumiramDoArquivo: Lancamento[];
  /**
   * Prováveis correções feitas no Excel: uma linha nova do arquivo com a mesma
   * data e o mesmo Fluxo de uma que sumiu (ex.: valor corrigido). A nova já
   * entrou; a antiga (`antigo`) também está em sumiramDoArquivo.
   */
  possiveisCorrecoes: { antigo: Lancamento; novo: Lancamento }[];
  categoriasNovas: string[];
  /** Categorias da planilha cujo tipo/classificação/descrição mudou no arquivo. */
  categoriasAlteradas: string[];
  /** Contas que saíram do cabeçalho do Patrimônio e não têm saldo em nenhum mês (ex.: renomeadas no Excel). */
  contasRemovidas: string[];
  mesesPatrimonioNovos: number;
  mesesPatrimonioAtualizados: number;
  /** Meses editados no app que a planilha não sobrescreveu. */
  mesesPatrimonioMantidos: number;
  /** Meses apagados no app que o arquivo ainda tem (continuam apagados). */
  mesesPatrimonioIgnorados: number;
}

/** Tira os campos que só existem na leitura de um arquivo (nunca vão para o app). */
function semCamposDeArquivo<T extends DadosImportados>(d: T): Omit<T, 'backup' | 'backupDesatualizado'> {
  const { backup: _b, backupDesatualizado: _d, ...resto } = d;
  return resto;
}

/** Lançamento da planilha que foi alterado no app (os dados não batem mais com a impressão). */
function editadoNoApp(l: Lancamento): boolean {
  if (!l.origem) return false;
  return l.origem.slice(0, l.origem.lastIndexOf('#')) !== base(l);
}

/**
 * Patrimônio: o mês editado no app vence; mês apagado no app (lápide em
 * mesesIgnorados) não volta; os outros o arquivo atualiza ou acrescenta.
 */
function mesclarPatrimonio(atual: DadosApp, doArquivo: readonly SnapshotPatrimonio[]) {
  const porMes = new Map(atual.patrimonio.map((s) => [s.mes, s]));
  const lapides = new Set(atual.mesesIgnorados ?? []);
  let novos = 0;
  let atualizados = 0;
  let mantidos = 0;
  let ignorados = 0;
  for (const s of doArquivo) {
    const existente = porMes.get(s.mes);
    if (lapides.has(s.mes) && !existente) {
      ignorados++;
    } else if (!existente) {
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
  return { patrimonio, novos, atualizados, mantidos, ignorados };
}

/**
 * Importa uma planilha para dentro do app (MESCLA; veja o topo do arquivo).
 *
 * Se o arquivo for um backup do app (`novo.backup`) e mesmo assim você
 * escolher mesclar, a mescla é pelos IDS dos lançamentos (que o backup
 * guarda), e não pela impressão digital: assim um lançamento criado ou
 * editado no app não aparece duas vezes. Para trocar tudo pelo backup, use
 * restaurarBackup().
 */
export function mesclarImportacao(
  atual: DadosApp | null,
  novo: DadosImportados,
  agora: string,
): { dados: DadosApp; mescla: ResumoMescla } {
  const arquivo = semCamposDeArquivo(novo);
  const vazio = {
    mescladoPorId: false,
    sumiramDoArquivo: [],
    possiveisCorrecoes: [],
    categoriasAlteradas: [],
    contasRemovidas: [],
    mesesPatrimonioIgnorados: 0,
  };

  const imp = impressoes(arquivo.lancamentos);
  const importados = arquivo.lancamentos.map((l, i) => ({ ...l, id: `P:${imp[i]}`, origem: imp[i] }));

  if (!atual) {
    const dados: DadosApp = {
      ...arquivo,
      lancamentos: importados,
      versao: 2,
      ignorados: [],
      ultimoBackup: null,
      alteradoEm: agora,
    };
    return {
      dados,
      mescla: {
        ...vazio,
        primeiraImportacao: true,
        lancamentosNovos: importados.length,
        lancamentosJaNoApp: 0,
        lancamentosIgnorados: 0,
        categoriasNovas: [],
        mesesPatrimonioNovos: arquivo.patrimonio.length,
        mesesPatrimonioAtualizados: 0,
        mesesPatrimonioMantidos: 0,
      },
    };
  }

  if (novo.backup) return mesclarBackup(atual, novo.backup.app, agora);

  // Categorias: as do app + as novas da planilha. As que vieram da planilha
  // (não criadas no app) seguem o arquivo: tipo, classificação e descrição.
  const doArquivo = new Map(arquivo.categorias.map((c) => [c.chave, c]));
  const categoriasAlteradas: string[] = [];
  const atualizadas = atual.categorias.map((c) => {
    const f = doArquivo.get(c.chave);
    if (!f || c.criadaNoApp) return c;
    if (f.tipoChave === c.tipoChave && f.tipoNome === c.tipoNome && f.classificacao === c.classificacao && f.descricao === c.descricao) {
      return c;
    }
    categoriasAlteradas.push(c.nome);
    return { ...c, tipoChave: f.tipoChave, tipoNome: f.tipoNome, classificacao: f.classificacao, descricao: f.descricao };
  });
  const chavesCat = new Set(atual.categorias.map((c) => c.chave));
  const categoriasNovas = arquivo.categorias.filter((c) => !chavesCat.has(c.chave));
  const categorias = [...atualizadas, ...categoriasNovas];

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
  const porId = new Map(lancamentos.map((l) => [l.id, l]));

  // O que veio da planilha, não foi mexido no app e não está mais no arquivo.
  const noArquivo = new Set(imp);
  const sumiramDoArquivo = atual.lancamentos
    .filter((l) => l.origem && !noArquivo.has(l.origem) && !editadoNoApp(l))
    .map((l) => porId.get(l.id)!);
  // Correção provável: linha nova com a mesma data e o mesmo Fluxo de uma que sumiu.
  const livres = [...sumiramDoArquivo];
  const possiveisCorrecoes: ResumoMescla['possiveisCorrecoes'] = [];
  for (const n of entram) {
    const i = livres.findIndex((a) => a.data === n.data && chaveDe(a.fluxo) === chaveDe(n.fluxo));
    if (i < 0) continue;
    possiveisCorrecoes.push({ antigo: livres[i]!, novo: porId.get(n.id)! });
    livres.splice(i, 1);
  }

  const pat = mesclarPatrimonio(atual, arquivo.patrimonio);

  // Contas: o cabeçalho do arquivo manda (inclusive nomes e ordem). Uma conta
  // do app que não está mais no arquivo (ex.: renomeada no Excel) só fica se
  // ainda tiver saldo em algum mês (ex.: num mês editado no app).
  let contas = atual.contas;
  let contasRemovidas: string[] = [];
  if (arquivo.contas.length) {
    const chavesArquivo = new Set(arquivo.contas.map((c) => c.chave));
    const temSaldo = (chave: Chave) => pat.patrimonio.some((s) => s.saldosCentavos[chave] !== null && s.saldosCentavos[chave] !== undefined);
    const fora = atual.contas.filter((c) => !chavesArquivo.has(c.chave));
    contasRemovidas = fora.filter((c) => !temSaldo(c.chave)).map((c) => c.nome);
    contas = [...arquivo.contas, ...fora.filter((c) => temSaldo(c.chave))].map((c, i) => ({ ...c, ordem: i }));
  }

  return {
    dados: {
      ...atual,
      categorias,
      lancamentos,
      contas,
      patrimonio: pat.patrimonio,
      orcamento: arquivo.orcamento ?? atual.orcamento,
      resumo: arquivo.resumo,
      alteradoEm: agora,
    },
    mescla: {
      ...vazio,
      primeiraImportacao: false,
      lancamentosNovos: entram.length,
      lancamentosJaNoApp: jaExistiam,
      lancamentosIgnorados: foramIgnorados,
      sumiramDoArquivo,
      possiveisCorrecoes,
      categoriasNovas: categoriasNovas.map((c) => c.nome),
      categoriasAlteradas,
      contasRemovidas,
      mesesPatrimonioNovos: pat.novos,
      mesesPatrimonioAtualizados: pat.atualizados,
      mesesPatrimonioMantidos: pat.mantidos,
      mesesPatrimonioIgnorados: pat.ignorados,
    },
  };
}

/**
 * Mescla com a cópia completa de um backup, pelos IDS:
 * - lançamento cujo id (ou origem na planilha) já está no app: fica o do app;
 * - lançamento da planilha que você apagou no app: continua de fora;
 * - o resto entra. Os "ignorados" dos dois lados são somados.
 * Categorias e contas novas entram; patrimônio segue a regra de sempre.
 */
function mesclarBackup(atual: DadosApp, copia: DadosApp, agora: string): { dados: DadosApp; mescla: ResumoMescla } {
  const b = migrar(semCamposDeArquivo(copia) as DadosApp);
  const ids = new Set(atual.lancamentos.map((l) => l.id));
  const origens = new Set(atual.lancamentos.map((l) => l.origem).filter((o): o is string => !!o));
  const apagadosNoApp = new Set(atual.ignorados);
  let jaExistiam = 0;
  let foramIgnorados = 0;
  const entram: Lancamento[] = [];
  for (const l of b.lancamentos) {
    if (ids.has(l.id) || (l.origem && origens.has(l.origem))) jaExistiam++;
    else if (l.origem && apagadosNoApp.has(l.origem)) foramIgnorados++;
    else entram.push(l);
  }

  const chavesCat = new Set(atual.categorias.map((c) => c.chave));
  const categoriasNovas = b.categorias.filter((c) => !chavesCat.has(c.chave));
  const categorias = [...atual.categorias, ...categoriasNovas];
  const chavesConta = new Set(atual.contas.map((c) => c.chave));
  const contas = [...atual.contas, ...b.contas.filter((c) => !chavesConta.has(c.chave))].map((c, i) => ({ ...c, ordem: i }));
  const pat = mesclarPatrimonio(atual, b.patrimonio);

  return {
    dados: {
      ...atual,
      categorias,
      lancamentos: ordenar(reclassificar([...atual.lancamentos, ...entram], categorias)),
      contas,
      patrimonio: pat.patrimonio,
      orcamento: b.orcamento ?? atual.orcamento,
      ignorados: [...new Set([...atual.ignorados, ...b.ignorados])],
      resumo: b.resumo,
      alteradoEm: agora,
    },
    mescla: {
      primeiraImportacao: false,
      mescladoPorId: true,
      lancamentosNovos: entram.length,
      lancamentosJaNoApp: jaExistiam,
      lancamentosIgnorados: foramIgnorados,
      sumiramDoArquivo: [],
      possiveisCorrecoes: [],
      categoriasNovas: categoriasNovas.map((c) => c.nome),
      categoriasAlteradas: [],
      contasRemovidas: [],
      mesesPatrimonioNovos: pat.novos,
      mesesPatrimonioAtualizados: pat.atualizados,
      mesesPatrimonioMantidos: pat.mantidos,
      mesesPatrimonioIgnorados: pat.ignorados,
    },
  };
}

/**
 * RESTAURAR um backup: os dados do app passam a ser exatamente os da cópia
 * guardada no arquivo (substitui tudo). Só a data da última alteração muda.
 */
export function restaurarBackup(backupApp: DadosApp, agora: string): DadosApp {
  return { ...migrar(semCamposDeArquivo(backupApp) as DadosApp), alteradoEm: agora };
}

/**
 * Remove vários lançamentos de uma vez (ex.: os que sumiram do arquivo).
 * Os que vieram da planilha vão para os ignorados: a reimportação não os traz de volta.
 */
export function removerLancamentos(dados: DadosApp, ids: readonly string[], agora: string): DadosApp {
  const alvo = new Set(ids);
  const removidos = dados.lancamentos.filter((l) => alvo.has(l.id));
  if (!removidos.length) return dados;
  const origens = removidos.map((l) => l.origem).filter((o): o is string => !!o);
  return {
    ...dados,
    lancamentos: dados.lancamentos.filter((l) => !alvo.has(l.id)),
    ignorados: [...new Set([...dados.ignorados, ...origens])],
    alteradoEm: agora,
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
  /** Forma de pagamento; null apaga a que existia (ao corrigir). */
  formaPagamento?: FormaPagamento | null;
}

/** Copia a forma de pagamento do formulário para o lançamento (null/undefined = sem). */
function comForma<T extends Partial<Lancamento>>(l: T, forma: FormaPagamento | null | undefined): T {
  const { formaPagamento: _f, ...resto } = l;
  return (forma ? { ...resto, formaPagamento: forma } : resto) as T;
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
  // Centavos são inteiros: arredonda antes de validar (NaN/Infinity são recusados).
  const valorCentavos = Number.isFinite(d.valorCentavos) ? Math.round(d.valorCentavos) : Number.NaN;
  const erros = validarLancamento({ ...d, valorCentavos }, dados.categorias);
  if (erros.length) throw new Error(erros.join(' '));
  const campos = {
    data: d.data,
    mes: mesDe(d.data),
    valorCentavos,
    fluxo: dados.categorias.find((c) => c.chave === chaveDe(d.fluxo))!.nome,
    observacao: textoLimpo(d.observacao),
  };
  let lancamentos: Lancamento[];
  if (id) {
    if (!dados.lancamentos.some((l) => l.id === id)) throw new Error('Lançamento não encontrado.');
    lancamentos = dados.lancamentos.map((l) =>
      l.id === id ? (d.formaPagamento === undefined ? { ...l, ...campos } : comForma({ ...l, ...campos }, d.formaPagamento)) : l,
    );
  } else {
    const novo: Lancamento = comForma({
      id: novoId(),
      linha: 0,
      ...campos,
      categoriaChave: null,
      tipoChave: CHAVE_SEM_CATEGORIA,
      classificacao: 'Sem categoria' as const,
    }, d.formaPagamento);
    lancamentos = [...dados.lancamentos, novo];
  }
  return { ...dados, lancamentos: ordenar(reclassificar(lancamentos, dados.categorias)), alteradoEm: agora };
}

/**
 * Adiciona vários lançamentos de uma vez (ex.: vindos de um extrato).
 * Confere todos antes: se um tiver problema, nada é adicionado.
 * Devolve os dados novos e os ids criados (para "Desfazer").
 */
export function adicionarLancamentos(
  dados: DadosApp,
  lista: readonly DadosLancamento[],
  agora: string,
  prefixoId = `A-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
): { dados: DadosApp; ids: string[] } {
  lista.forEach((d, i) => {
    const erros = validarLancamento({ ...d, valorCentavos: Math.round(d.valorCentavos) }, dados.categorias);
    if (erros.length) throw new Error(`Linha ${i + 1}: ${erros.join(' ')}`);
  });
  const novos: Lancamento[] = lista.map((d, i) =>
    comForma({
      id: `${prefixoId}-${i}`,
      linha: 0,
      data: d.data,
      mes: mesDe(d.data),
      valorCentavos: Math.round(d.valorCentavos),
      fluxo: dados.categorias.find((c) => c.chave === chaveDe(d.fluxo))!.nome,
      observacao: textoLimpo(d.observacao),
      categoriaChave: null,
      tipoChave: CHAVE_SEM_CATEGORIA,
      classificacao: 'Sem categoria' as const,
    }, d.formaPagamento),
  );
  if (!novos.length) return { dados, ids: [] };
  const lancamentos = ordenar(reclassificar([...dados.lancamentos, ...novos], dados.categorias));
  return { dados: { ...dados, lancamentos, alteradoEm: agora }, ids: novos.map((l) => l.id) };
}

// ---------------------------------------------------------------------------
// Compra parcelada (crédito)
// ---------------------------------------------------------------------------

/** Mesmo dia, n meses depois ("2026-01-31" + 1 → "2026-02-28"). */
export function mesmoDiaDepois(data: string, n: number): string {
  const mes = somarMeses(mesDe(data), n);
  const dia = Math.min(Number(data.slice(8, 10)), diasNoMes(mes));
  return `${mes}-${String(dia).padStart(2, '0')}`;
}

/**
 * Divide o total em parcelas de centavos inteiros. A sobra dos centavos vai
 * para a 1ª parcela: R$ 100,00 em 3x → 33,34 + 33,33 + 33,33.
 */
export function dividirEmParcelas(totalCentavos: number, parcelas: number): number[] {
  const n = Math.max(1, Math.floor(parcelas));
  const base = Math.trunc(totalCentavos / n);
  const lista = Array.from({ length: n }, () => base);
  lista[0] = totalCentavos - base * (n - 1);
  return lista;
}

export const MAX_PARCELAS = 48;

/**
 * Lança uma compra no crédito dividida em parcelas: cria uma por mês (a 1ª na
 * data da compra), com "(1/3)", "(2/3)"... na observação. `d.valorCentavos` é
 * o TOTAL da compra. Parcelas em meses futuros só entram nos painéis quando o
 * mês chega.
 */
export function lancarParcelado(
  dados: DadosApp,
  d: DadosLancamento,
  parcelas: number,
  agora: string,
  grupo = `P-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
): { dados: DadosApp; ids: string[] } {
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > MAX_PARCELAS) throw new Error(`Parcelas: de 1 a ${MAX_PARCELAS}.`);
  if (parcelas === 1) {
    return adicionarLancamentos(dados, [{ ...d, formaPagamento: 'Crédito' }], agora, grupo);
  }
  if (d.valorCentavos < parcelas) throw new Error('Valor pequeno demais para tantas parcelas.');
  const valores = dividirEmParcelas(Math.round(d.valorCentavos), parcelas);
  const obs = textoLimpo(d.observacao);
  const lista = valores.map((v, i) => ({
    ...d,
    data: mesmoDiaDepois(d.data, i),
    valorCentavos: v,
    observacao: `${obs ? `${obs} ` : ''}(${i + 1}/${parcelas})`,
    formaPagamento: 'Crédito' as const,
  }));
  const r = adicionarLancamentos(dados, lista, agora, grupo);
  const marcadas = new Map(r.ids.map((id, i) => [id, i + 1]));
  return {
    ids: r.ids,
    dados: {
      ...r.dados,
      lancamentos: r.dados.lancamentos.map((l) => (marcadas.has(l.id) ? { ...l, parcela: { grupo, numero: marcadas.get(l.id)!, total: parcelas } } : l)),
    },
  };
}

/** Ids desta parcela e das seguintes da mesma compra (para "apagar esta e as próximas"). */
export function parcelasDaquiPraFrente(dados: DadosApp, id: string): string[] {
  const alvo = dados.lancamentos.find((l) => l.id === id);
  if (!alvo?.parcela) return alvo ? [alvo.id] : [];
  const { grupo, numero } = alvo.parcela;
  return dados.lancamentos.filter((l) => l.parcela?.grupo === grupo && l.parcela.numero >= numero).map((l) => l.id);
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
  if (cotacaoUsd !== null && !(Number.isFinite(cotacaoUsd) && cotacaoUsd > 0)) throw new Error('A cotação do dólar deve ser maior que zero.');
  const saldos: Record<Chave, number | null> = {};
  for (const c of dados.contas) {
    const v = saldosCentavos[c.chave];
    if (v === null || v === undefined) { saldos[c.chave] = null; continue; }
    if (!Number.isFinite(v)) throw new Error(`Saldo inválido em "${c.nome}".`);
    saldos[c.chave] = Math.round(v); // centavos são inteiros
  }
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
  // Salvar de novo um mês apagado tira a "lápide" dele.
  const resto = (dados.mesesIgnorados ?? []).filter((m) => m !== mes);
  const { mesesIgnorados: _m, ...semLapides } = dados;
  return { ...semLapides, ...(resto.length ? { mesesIgnorados: resto } : {}), patrimonio, alteradoEm: agora };
}

/**
 * Remove um mês do patrimônio. O mês ganha uma "lápide" (mesesIgnorados):
 * reimportar a planilha não o traz de volta.
 */
export function apagarPatrimonio(dados: DadosApp, mes: string, agora: string): DadosApp {
  const mesesIgnorados = [...new Set([...(dados.mesesIgnorados ?? []), mes])].sort();
  return { ...dados, patrimonio: dados.patrimonio.filter((s) => s.mes !== mes), mesesIgnorados, alteradoEm: agora };
}

/** Cria uma conta nova no patrimônio (ex.: "Nubank", "Tesouro Direto", "Conta nos EUA"). */
export function criarConta(dados: DadosApp, nome: string, moeda: 'BRL' | 'USD', agora: string): DadosApp {
  const limpo = textoLimpo(nome);
  if (!limpo) throw new Error('Informe o nome da conta.');
  const chave = chaveDe(limpo);
  if (dados.contas.some((c) => c.chave === chave)) throw new Error(`Já existe a conta "${limpo}".`);
  const conta = { chave, nome: limpo, moeda, ordem: dados.contas.length };
  return { ...dados, contas: [...dados.contas, conta], alteradoEm: agora };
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
