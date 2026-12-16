// =============================================================================
// Leitura do arquivo .xlsx (ponto de entrada da importação).
//
// Usa o SheetJS só para abrir o arquivo e transformar cada aba numa matriz.
// Todo o resto (achar cabeçalhos, validar, recalcular) fica em normalizar.ts.
// Funciona igual no navegador e no Node (testes e scripts).
// =============================================================================

import * as XLSX from 'xlsx';
import { ABA_BACKUP, assinaturaDados, decodificarBackup } from './backupEmbutido';
import { lerCategorias, lerLancamentos, lerOrcamento, lerPatrimonio, type OpcoesLeitura } from './normalizar';
import { chaveDe } from './texto';
import type { Aviso, DadosImportados, Matriz } from './tipos';

/** Nomes das abas que o app procura (comparação sem maiúsculas/espaços extras). */
export const ABAS = {
  entrada: 'Entrada',
  categorias: 'Descrição das despesas',
  orcamento: 'Orçamento',
  patrimonio: 'Patrimônio',
} as const;

/**
 * Converte uma aba em matriz SEMPRE começando na célula A1, para que
 * matriz[l][c] corresponda à linha l+1 e à coluna c (0 = A) da planilha.
 */
export function abaParaMatriz(aba: XLSX.WorkSheet): Matriz {
  // Não confiamos no "!ref": ele vem da etiqueta <dimension> do arquivo, que
  // pode estar desatualizada (ex.: linhas acrescentadas no Patrimônio).
  // Calculamos a faixa real a partir das células que existem.
  let maxLinha = -1;
  let maxColuna = -1;
  for (const endereco of Object.keys(aba)) {
    if (endereco.startsWith('!')) continue;
    const { r, c } = XLSX.utils.decode_cell(endereco);
    if (r > maxLinha) maxLinha = r;
    if (c > maxColuna) maxColuna = c;
  }
  if (maxLinha < 0) return [];
  const faixa = { s: { r: 0, c: 0 }, e: { r: maxLinha, c: maxColuna } };
  const refOriginal = aba['!ref'];
  aba['!ref'] = XLSX.utils.encode_range(faixa);
  try {
    return XLSX.utils.sheet_to_json<unknown[]>(aba, {
      header: 1,
      raw: true,        // números como números (datas = número serial)
      defval: null,     // célula vazia = null
      blankrows: true,  // mantém linhas vazias para os índices baterem
    });
  } finally {
    aba['!ref'] = refOriginal; // não altera o objeto de quem chamou
  }
}

/** Acha uma aba pelo nome, ignorando maiúsculas e espaços extras. */
function acharAba(livro: XLSX.WorkBook, nome: string): XLSX.WorkSheet | null {
  const alvo = chaveDe(nome);
  const real = livro.SheetNames.find((n) => chaveDe(n) === alvo);
  return real ? livro.Sheets[real] ?? null : null;
}

/**
 * Lê a planilha inteira e devolve os dados normalizados + resumo com avisos.
 *
 * @param conteudo bytes do arquivo (ArrayBuffer ou Uint8Array)
 * @param nomeArquivo usado só no resumo
 * @param agora data/hora da importação (parâmetro para facilitar testes)
 */
export function lerPlanilha(
  conteudo: ArrayBuffer | Uint8Array,
  nomeArquivo: string,
  agora: Date = new Date(),
): DadosImportados {
  const livro = XLSX.read(conteudo, {
    type: 'array',
    cellDates: false,   // datas chegam como número serial (sem problema de fuso)
    cellFormula: false, // não precisamos das fórmulas
    cellHTML: false,
    cellStyles: false,
  });

  // Sistema de datas 1904 (Excel antigo de Mac): os seriais precisam de ajuste.
  const opcoes: OpcoesLeitura = { data1904: !!livro.Workbook?.WBProps?.date1904 };

  const avisos: Aviso[] = [];
  const matrizDe = (nome: string, obrigatoria: boolean): Matriz | null => {
    const aba = acharAba(livro, nome);
    if (!aba) {
      avisos.push({
        tipo: 'aba_ausente',
        aba: nome,
        mensagem: obrigatoria
          ? `A aba "${nome}" não existe na planilha.`
          : `A aba "${nome}" não existe; essa parte do app ficará vazia.`,
      });
      return null;
    }
    return abaParaMatriz(aba);
  };

  const mCategorias = matrizDe(ABAS.categorias, true);
  const mEntrada = matrizDe(ABAS.entrada, true);
  const mOrcamento = matrizDe(ABAS.orcamento, false);
  const mPatrimonio = matrizDe(ABAS.patrimonio, false);

  const categorias = mCategorias ? lerCategorias(mCategorias, ABAS.categorias, avisos) : [];
  const { lancamentos, nLinhasVazias } = mEntrada
    ? lerLancamentos(mEntrada, categorias, ABAS.entrada, avisos, opcoes)
    : { lancamentos: [], nLinhasVazias: 0 };
  const orcamento = mOrcamento ? lerOrcamento(mOrcamento, ABAS.orcamento, avisos) : null;
  const { contas, snapshots } = mPatrimonio
    ? lerPatrimonio(mPatrimonio, ABAS.patrimonio, avisos, opcoes)
    : { contas: [], snapshots: [] };

  // Lançamentos sempre em ordem de data (e de linha, para empates).
  lancamentos.sort((a, b) => a.data.localeCompare(b.data) || a.linha - b.linha);

  const dados: DadosImportados = {
    categorias,
    lancamentos,
    contas,
    patrimonio: snapshots,
    orcamento,
    resumo: {
      arquivo: nomeArquivo,
      importadoEm: agora.toISOString(),
      periodo: lancamentos.length
        ? { inicio: lancamentos[0]!.data, fim: lancamentos[lancamentos.length - 1]!.data }
        : null,
      nLancamentos: lancamentos.length,
      nCategorias: categorias.length,
      nLinhasVazias,
      avisos,
    },
  };

  // Backup exportado pelo app: traz a cópia completa da aba oculta, se as abas
  // visíveis não foram mudadas depois (assinatura igual).
  const abaBackup = livro.Sheets[ABA_BACKUP];
  if (abaBackup) {
    const linhas = abaParaMatriz(abaBackup).map((linha) => linha[0] ?? null);
    const backup = decodificarBackup(linhas);
    if (backup && backup.assinatura === assinaturaDados(dados)) {
      dados.backup = { app: backup.app, exportadoEm: backup.exportadoEm, ...(backup.edicaoOrcamento === undefined ? {} : { edicaoOrcamento: backup.edicaoOrcamento }) };
    } else {
      dados.backupDesatualizado = true;
    }
  }
  return dados;
}
