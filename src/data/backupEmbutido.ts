// =============================================================================
// Cópia completa dos dados do app DENTRO do backup .xlsx.
//
// As abas visíveis do backup (Entrada, Patrimônio...) não guardam tudo: não
// têm os ids dos lançamentos, o que foi apagado/editado no app (ignorados),
// os meses apagados, as metas editadas etc. Para o backup RESTAURAR
// exatamente, o app grava também uma cópia completa numa aba oculta
// ("_painel"):
//
//   A1 = marcador ("PAINEL-FINANCEIRO-BACKUP-1")
//   A2, A3, ... = pedaços de texto (até 32.000 caracteres cada, o limite de
//                 uma célula é 32.767) que, juntos, formam o JSON compactado
//                 (gzip) e escrito em base64 (só letras, números, + / =).
//
// O JSON também leva uma ASSINATURA das abas visíveis. Se alguém mudar a
// planilha no Excel depois do backup, a assinatura não bate: a cópia oculta
// estaria velha e é descartada (o arquivo vira uma planilha comum).
//
// Funções puras; funcionam no navegador e no Node.
// =============================================================================

import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { BackupEmbutido, DadosApp, DadosImportados } from './tipos';

/** Nome da aba oculta. */
export const ABA_BACKUP = '_painel';
/** Primeira célula da aba oculta: identifica o formato. */
export const MARCADOR_BACKUP = 'PAINEL-FINANCEIRO-BACKUP-1';
/** Tamanho de cada pedaço (abaixo do limite de 32.767 de uma célula). */
const TAMANHO_PEDACO = 32000;

/** O que vai, em JSON, na aba oculta. */
interface Conteudo extends BackupEmbutido {
  formato: 1;
  assinatura: string;
}

// ---------------------------------------------------------------------------
// base64 (btoa/atob existem no navegador e no Node; vão em blocos para não
// estourar o limite de argumentos de String.fromCharCode)
// ---------------------------------------------------------------------------

function paraBase64(bytes: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

function deBase64(texto: string): Uint8Array {
  const binario = atob(texto);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

// ---------------------------------------------------------------------------
// Assinatura das abas visíveis
// ---------------------------------------------------------------------------

/** Hash simples de texto (cyrb53): 53 bits em hexadecimal. Não é criptografia. */
function hash(texto: string, semente = 0): string {
  let h1 = 0xdeadbeef ^ semente;
  let h2 = 0x41c6ce57 ^ semente;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/**
 * Assinatura do que foi LIDO das abas visíveis (categorias, lançamentos,
 * contas, patrimônio e orçamento). Ids, linhas e o resumo ficam de fora.
 */
export function assinaturaDados(d: DadosImportados): string {
  const essencial = {
    c: d.categorias.map((c) => [c.chave, c.nome, c.descricao, c.tipoChave, c.classificacao]),
    l: d.lancamentos.map((l) => [l.data, l.valorCentavos, l.fluxo, l.observacao]),
    k: d.contas.map((c) => [c.chave, c.moeda]),
    p: d.patrimonio.map((s) => [s.mes, Object.entries(s.saldosCentavos).sort(), s.cotacaoUsd]),
    o: d.orcamento,
  };
  const texto = JSON.stringify(essencial);
  return `${hash(texto, 1)}-${hash(texto, 2)}`;
}

// ---------------------------------------------------------------------------
// Codificar / decodificar
// ---------------------------------------------------------------------------

/** Tira do app os campos que só existem na leitura de um arquivo. */
function semCamposDeArquivo(app: DadosApp): DadosApp {
  const { backup: _b, backupDesatualizado: _d, ...resto } = app;
  return resto as DadosApp;
}

/**
 * Monta as linhas da aba oculta: [marcador, pedaço1, pedaço2, ...].
 * @param assinatura assinaturaDados() do que as abas visíveis do mesmo arquivo contêm
 */
export function codificarBackup(backup: BackupEmbutido, assinatura: string): string[] {
  const conteudo: Conteudo = {
    formato: 1,
    assinatura,
    exportadoEm: backup.exportadoEm,
    app: semCamposDeArquivo(backup.app),
    ...(backup.edicaoOrcamento === undefined ? {} : { edicaoOrcamento: backup.edicaoOrcamento }),
  };
  const texto = paraBase64(gzipSync(strToU8(JSON.stringify(conteudo)), { level: 9 }));
  const pedacos: string[] = [];
  for (let i = 0; i < texto.length; i += TAMANHO_PEDACO) pedacos.push(texto.slice(i, i + TAMANHO_PEDACO));
  return [MARCADOR_BACKUP, ...pedacos];
}

/**
 * Lê as linhas da aba oculta. Devolve null se o formato não for reconhecido
 * ou o conteúdo estiver danificado.
 */
export function decodificarBackup(linhas: readonly unknown[]): (BackupEmbutido & { assinatura: string }) | null {
  if (linhas[0] !== MARCADOR_BACKUP) return null;
  try {
    const texto = linhas.slice(1).map((t) => (typeof t === 'string' ? t : '')).join('');
    const conteudo = JSON.parse(strFromU8(gunzipSync(deBase64(texto)))) as Partial<Conteudo>;
    if (conteudo.formato !== 1 || !conteudo.app || !Array.isArray(conteudo.app.lancamentos) || typeof conteudo.assinatura !== 'string') {
      return null;
    }
    return {
      app: conteudo.app,
      exportadoEm: String(conteudo.exportadoEm ?? ''),
      assinatura: conteudo.assinatura,
      ...(conteudo.edicaoOrcamento === undefined ? {} : { edicaoOrcamento: conteudo.edicaoOrcamento }),
    };
  } catch {
    return null;
  }
}
