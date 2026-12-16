// =============================================================================
// Armazenamento local (IndexedDB do navegador). Nada sai do aparelho.
//
// Um banco "painel-financeiro" com um único depósito chave → valor:
// - "dados": os dados do app (planilha mesclada + o que foi lançado aqui);
// - "prefs": preferências e metas editadas no app (sobrevivem à reimportação).
// Usa a API nativa do navegador, sem bibliotecas.
// =============================================================================

import type { DadosApp, DadosImportados } from './tipos';

const NOME_BANCO = 'painel-financeiro';
const VERSAO = 1;
const DEPOSITO = 'kv';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NOME_BANCO, VERSAO);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DEPOSITO)) req.result.createObjectStore(DEPOSITO);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Executa uma operação num depósito e devolve o resultado. */
async function operar<T>(modo: IDBTransactionMode, acao: (d: IDBObjectStore) => IDBRequest): Promise<T> {
  const banco = await abrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = banco.transaction(DEPOSITO, modo);
      const req = acao(tx.objectStore(DEPOSITO));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    banco.close();
  }
}

export async function lerValor<T>(chave: string): Promise<T | undefined> {
  return operar<T | undefined>('readonly', (d) => d.get(chave));
}

export async function gravarValor(chave: string, valor: unknown): Promise<void> {
  await operar('readwrite', (d) => d.put(valor, chave));
}

/** Pode vir no formato antigo (só importados): passe por edicao.migrar(). */
export const carregarDados = () => lerValor<DadosImportados | DadosApp>('dados');
export const salvarDados = (dados: DadosApp) => gravarValor('dados', dados);

/** Apaga TODOS os dados do app neste aparelho (dados e preferências). */
export function apagarTudo(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(NOME_BANCO);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve(); // fecha quando as abas abertas liberarem
  });
}

// ---------------------------------------------------------------------------
// Cópia anterior (para "desfazer importação")
// ---------------------------------------------------------------------------

const CHAVE_ANTERIOR = 'dados-anterior';

/** Guarda os dados de ANTES de uma importação/restauração (uma cópia só). */
export const salvarCopiaAnterior = (dados: DadosApp) => gravarValor(CHAVE_ANTERIOR, dados);
/** Lê a cópia de antes da última importação (undefined se não houver). */
export const lerCopiaAnterior = () => lerValor<DadosApp>(CHAVE_ANTERIOR);
/** Descarta a cópia anterior (depois de desfazer, ou quando não for mais útil). */
export const apagarCopiaAnterior = () => operar<undefined>('readwrite', (d) => d.delete(CHAVE_ANTERIOR)).then(() => undefined);

// ---------------------------------------------------------------------------
// Fila de gravações
// ---------------------------------------------------------------------------

/** Última tarefa da fila (as novas esperam por ela). */
let fila: Promise<unknown> = Promise.resolve();

/**
 * Põe uma tarefa (normalmente uma gravação) na fila: ela só começa quando a
 * anterior termina, mesmo que a anterior tenha dado erro. Assim duas
 * gravações nunca se misturam (ex.: salvar um lançamento enquanto uma
 * importação ainda está gravando). Devolve o resultado da própria tarefa.
 *
 * Atenção: não chame enfileirar() DENTRO de uma tarefa da fila (ela esperaria
 * por si mesma e nunca terminaria).
 */
export function enfileirar<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = fila.then(() => tarefa());
  // A fila segue mesmo se esta tarefa falhar; o erro vai para quem chamou.
  fila = resultado.catch(() => undefined);
  return resultado;
}
