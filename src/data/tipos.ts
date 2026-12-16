// =============================================================================
// Tipos do modelo de dados normalizado.
//
// Regras gerais:
// - Dinheiro é guardado em CENTAVOS INTEIROS (R$ 12,34 → 1234), para não
//   acumular erro de ponto flutuante. A formatação em R$ só acontece na UI.
// - Datas são texto ISO ("2026-03-14") e meses são "AAAA-MM" ("2026-03").
// - "Chave" é um texto normalizado (minúsculas, sem espaços extras) usado
//   para comparar nomes vindos da planilha. Veja src/data/texto.ts.
// =============================================================================

/** Texto normalizado com `chaveDe()` — use só para comparar, nunca para exibir. */
export type Chave = string;

/** Classificações aceitas (coluna "Classficação" da TabDespesas). */
export type Classificacao =
  | 'Receita'
  | 'Despesa'
  | 'Despesa Futura'
  | 'Investimentos'
  | 'Sem categoria';

/** Uma linha da TabDespesas (aba "Descrição das despesas"). */
export interface Categoria {
  chave: Chave;              // "assinaturas mensais"
  nome: string;              // "Assinaturas Mensais" (como está na planilha)
  descricao: string;
  tipoChave: Chave;          // "necessidades básicas"
  tipoNome: string;          // nome do tipo para exibir
  classificacao: Classificacao;
  ordem: number;             // coluna "nº" (ou a posição, se vier vazia)
  criadaNoApp?: boolean;     // criada pelo app (não veio da planilha)
  /** Arquivada: some das listas de escolha, mas o histórico continua contando. */
  arquivada?: boolean;
}

/** Como foi pago (só no app; a planilha não tem esta coluna). */
export type FormaPagamento = 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro';
export const FORMAS_PAGAMENTO: readonly FormaPagamento[] = ['Pix', 'Débito', 'Crédito', 'Dinheiro'];

/** Um lançamento da TabEntradas (aba "Entrada"), já normalizado. */
export interface Lancamento {
  id: string;                // "E-123" (planilha) ou "A-..." (criado no app)
  linha: number;             // linha na planilha; 0 = criado no app
  data: string;              // "2026-03-14"
  mes: string;               // "2026-03" (recalculado a partir da Data)
  valorCentavos: number;     // como lançado; negativo = estorno/ajuste
  fluxo: string;             // texto original da coluna Fluxo
  categoriaChave: Chave | null; // null → "Sem categoria"
  tipoChave: Chave;          // recalculado pela TabDespesas
  classificacao: Classificacao; // recalculada pela TabDespesas
  observacao: string;
  /** Impressão digital da linha da planilha de onde veio (ver src/data/edicao.ts). */
  origem?: string;
  formaPagamento?: FormaPagamento;
  /** Compra parcelada no crédito: as parcelas de uma compra têm o mesmo grupo. */
  parcela?: { grupo: string; numero: number; total: number };
}

/** Uma coluna de conta da aba Patrimônio. */
export interface ContaPatrimonio {
  chave: Chave;
  nome: string;
  moeda: 'BRL' | 'USD';
  ordem: number;
  /** Arquivada (conta encerrada): some do formulário; os saldos antigos continuam. */
  arquivada?: boolean;
}

/** Uma linha (mês) da aba Patrimônio. */
export interface SnapshotPatrimonio {
  linha: number;
  mes: string;                                   // "2026-03"
  saldosCentavos: Record<Chave, number | null>;  // por conta; USD em centavos de dólar
  cotacaoUsd: number | null;                     // R$ por US$ na data do preenchimento
  riquezaCentavos: number | null;                // null = "sem dado"
  editadoNoApp?: boolean;                        // true = a reimportação não sobrescreve
}

/** Metas da aba Orçamento. */
export interface Orcamento {
  percentuais: Record<Chave, number>;  // tipoChave → 0.55, 0.15...
  nomesTipos: Record<Chave, string>;   // tipoChave → nome para exibir
  rendaPrevistaCentavos: number;
  dividasCentavos: number;
}

export type TipoAviso =
  | 'categoria_desconhecida'
  | 'fluxo_vazio'
  | 'data_invalida'
  | 'valor_vazio'
  | 'valor_invalido'
  | 'linha_ignorada'
  | 'aba_ausente'
  | 'cabecalho_ausente'
  | 'categoria_duplicada'
  | 'classificacao_desconhecida'
  | 'patrimonio'
  | 'orcamento';

/** Um problema encontrado na importação (mostrado no resumo). */
export interface Aviso {
  tipo: TipoAviso;
  aba: string;
  linha?: number;
  mensagem: string;
}

/** Resumo da importação (mostrado ao usuário e guardado no aparelho). */
export interface ResumoImportacao {
  arquivo: string;
  importadoEm: string;                       // ISO com hora
  periodo: { inicio: string; fim: string } | null;
  nLancamentos: number;
  nCategorias: number;
  nLinhasVazias: number;
  avisos: Aviso[];
}

/** Tudo o que sai da leitura de uma planilha. */
export interface DadosImportados {
  categorias: Categoria[];
  lancamentos: Lancamento[];
  contas: ContaPatrimonio[];
  patrimonio: SnapshotPatrimonio[];
  orcamento: Orcamento | null;
  resumo: ResumoImportacao;
  /**
   * Só quando o arquivo é um BACKUP exportado pelo app (.xlsx com a aba oculta
   * "_painel"): a cópia COMPLETA dos dados do app no momento do backup, para
   * restaurar exatamente (ids, edições, ignorados, metas). Veja backupEmbutido.ts.
   * Nunca é guardado dentro de DadosApp.
   */
  backup?: BackupEmbutido;
  /**
   * true quando o arquivo tinha a cópia do app, mas as abas visíveis foram
   * alteradas no Excel depois do backup. A cópia é descartada (seria velha) e
   * o arquivo é tratado como uma planilha comum.
   */
  backupDesatualizado?: boolean;
}

/** A cópia completa dos dados do app guardada dentro do backup .xlsx. */
export interface BackupEmbutido {
  app: DadosApp;
  /** Metas do orçamento editadas no app (preferências), se houver. */
  edicaoOrcamento?: unknown;
  /** Quando o backup foi gerado (ISO com hora). */
  exportadoEm: string;
}

/**
 * Os dados que o app guarda no aparelho. O app é o "dono" deles: a planilha
 * é mesclada (veja src/data/edicao.ts) e tudo pode ser editado aqui.
 */
export interface DadosApp extends DadosImportados {
  versao: 2;
  /** Impressões de linhas da planilha apagadas/editadas no app (não voltam ao reimportar). */
  ignorados: string[];
  /** Quando foi exportado o último backup (.xlsx). */
  ultimoBackup: string | null;
  /** Última alteração feita no app (lançamento, patrimônio, categoria, importação). */
  alteradoEm: string | null;
  /**
   * Meses do patrimônio ("AAAA-MM") apagados no app: a reimportação da
   * planilha não os traz de volta. Salvar o mês de novo tira o mês daqui.
   */
  mesesIgnorados?: string[];
  /** Regras do extrato: "descrição contém X → categoria Y". */
  regrasExtrato?: RegraExtrato[];
  /** Lançamentos que se repetem todo mês (aluguel, assinaturas, salário). */
  recorrentes?: Recorrente[];
  /** Metas de objetivo, medidas pelo saldo das contas do patrimônio. */
  metas?: Meta[];
}

/** "Quando a descrição do extrato contém `contem`, use a categoria". */
export interface RegraExtrato {
  id: string;
  contem: string;
  categoriaChave: Chave;
}

/**
 * Lançamento que se repete todo mês. A partir do dia `dia` de cada mês (desde
 * `inicio`), o app mostra o aviso para lançar; ele só some quando você
 * resolve o mês (lançando ou pulando) — o mês vai para `resolvidos`.
 */
export interface Recorrente {
  id: string;
  descricao: string;          // vira a observação do lançamento
  valorCentavos: number;      // valor sugerido (pode mudar na hora de lançar)
  categoriaChave: Chave;
  dia: number;                // 1–31 (meses curtos usam o último dia)
  inicio: string;             // primeiro mês "AAAA-MM" que gera aviso
  formaPagamento?: FormaPagamento;
  resolvidos: string[];       // meses "AAAA-MM" já lançados ou pulados
  ativo: boolean;
}

/** Meta de objetivo: alvo em reais ou em meses de gasto, somando as contas escolhidas. */
export interface Meta {
  id: string;
  nome: string;
  contas: Chave[];
  alvo: { tipo: 'valor'; centavos: number } | { tipo: 'meses'; meses: number };
}

/** Matriz de células: linhas × colunas, como vem do SheetJS (header: 1). */
export type Matriz = unknown[][];
