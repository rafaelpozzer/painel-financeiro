// =============================================================================
// Texto de um PDF, linha a linha, com a biblioteca pdf.js (roda no aparelho).
//
// Este arquivo só é carregado quando o usuário escolhe um PDF (a biblioteca é
// grande). O "worker" da pdf.js é servido pelo próprio app (nada de CDN).
// =============================================================================

import { GlobalWorkerOptions, getDocument, PasswordResponses } from 'pdfjs-dist';
import urlDoWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = urlDoWorker;

/** Erro lançado quando o PDF tem senha (e a senha não foi dada ou está errada). */
export class ErroSenhaPdf extends Error {
  senhaErrada: boolean;
  constructor(senhaErrada: boolean) {
    super(senhaErrada ? 'Senha do PDF incorreta.' : 'Este PDF tem senha.');
    this.name = 'ErroSenhaPdf';
    this.senhaErrada = senhaErrada;
  }
}

interface ItemTexto {
  str: string;
  transform: number[];
  width: number;
}

/**
 * Devolve as linhas de texto do PDF, página por página, de cima para baixo.
 * Itens com a mesma altura (y) na página formam uma linha.
 */
export async function linhasDoPdf(bytes: Uint8Array, senha?: string): Promise<string[]> {
  // Sem "onPassword", a pdf.js recusa o PDF com senha (PasswordException) em vez de esperar.
  const tarefa = getDocument({ data: bytes.slice(), password: senha });
  let doc;
  try {
    doc = await tarefa.promise;
  } catch (e) {
    await tarefa.destroy();
    if (e instanceof Error && e.name === 'PasswordException') {
      const codigo = (e as Error & { code?: number }).code;
      throw new ErroSenhaPdf(codigo === PasswordResponses.INCORRECT_PASSWORD || !!senha);
    }
    throw e;
  }
  const linhas: string[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const pagina = await doc.getPage(p);
      const conteudo = await pagina.getTextContent();
      const itens = (conteudo.items as ItemTexto[]).filter((i) => typeof i.str === 'string' && i.str.trim() !== '');
      // Agrupa por y (com tolerância de 3 unidades) e ordena por x.
      const grupos: { y: number; itens: ItemTexto[] }[] = [];
      for (const item of itens) {
        const y = item.transform[5]!;
        const g = grupos.find((x) => Math.abs(x.y - y) <= 3);
        if (g) g.itens.push(item);
        else grupos.push({ y, itens: [item] });
      }
      grupos.sort((a, b) => b.y - a.y);
      for (const g of grupos) {
        g.itens.sort((a, b) => a.transform[4]! - b.transform[4]!);
        linhas.push(g.itens.map((i) => i.str.trim()).join(' '));
      }
    }
  } finally {
    await tarefa.destroy();
  }
  return linhas;
}
