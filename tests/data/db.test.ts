// Fila de gravações do IndexedDB (a parte que não depende do navegador).
import { describe, expect, it } from 'vitest';
import { enfileirar } from '../../src/data/db';

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('enfileirar', () => {
  it('executa uma tarefa de cada vez, na ordem, mesmo se uma falhar', async () => {
    const log: string[] = [];
    const tarefa = (nome: string, ms: number, falha = false) => async () => {
      log.push(`início ${nome}`);
      await esperar(ms);
      log.push(`fim ${nome}`);
      if (falha) throw new Error(nome);
      return nome;
    };
    const a = enfileirar(tarefa('a', 20));
    const b = enfileirar(tarefa('b', 1, true));
    const c = enfileirar(tarefa('c', 5));
    await expect(a).resolves.toBe('a');
    await expect(b).rejects.toThrow('b');
    await expect(c).resolves.toBe('c');
    expect(log).toEqual(['início a', 'fim a', 'início b', 'fim b', 'início c', 'fim c']);
  });
});
