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
}

/** Um lançamento da TabEntradas (aba "Entrada"), já normalizado. */
export interface Lancamento {
  id: string;                // "E-123" → linha 123 da planilha
  linha: number;
  data: string;              // "2026-03-14"
  mes: string;               // "2026-03" (recalculado a partir da Data)
  valorCentavos: number;     // como lançado; negativo = estorno/ajuste
  fluxo: string;             // texto original da coluna Fluxo
  categoriaChave: Chave | null; // null → "Sem categoria"
  tipoChave: Chave;          // recalculado pela TabDespesas
  classificacao: Classificacao; // recalculada pela TabDespesas
  observacao: string;
}

/** Uma coluna de conta da aba Patrimônio. */
export interface ContaPatrimonio {
  chave: Chave;
  nome: string;
  moeda: 'BRL' | 'USD';
  ordem: number;
}

/** Uma linha (mês) da aba Patrimônio. */
export interface SnapshotPatrimonio {
  linha: number;
  mes: string;                                   // "2026-03"
  saldosCentavos: Record<Chave, number | null>;  // por conta; USD em centavos de dólar
  cotacaoUsd: number | null;                     // R$ por US$ na data do preenchimento
  riquezaCentavos: number | null;                // null = "sem dado"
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
}

/** Matriz de células: linhas × colunas, como vem do SheetJS (header: 1). */
export type Matriz = unknown[][];
