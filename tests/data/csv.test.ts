import { describe, expect, it } from 'vitest';
import { dataBr, gerarCsv, protegerTexto } from '../../src/data/csv';
import { basePequena } from '../metrics/auxiliar';

describe('CSV', () => {
  it('gera no formato do Excel brasileiro', () => {
    const base = basePequena([
      ['2026-03-14', 1234.5, 'Supermercado', 'compra; do "mês"'],
      ['2026-03-15', -0.4, 'Supermercado', 'estorno'],
      ['2026-03-16', 10, 'Pet shop'],
    ]);
    const csv = gerarCsv(base.lancamentos, base.categorias);
    expect(csv.startsWith('﻿Data;Valor (R$);Fluxo;')).toBe(true);
    const linhas = csv.trim().split('\r\n');
    expect(linhas[1]).toBe('14/03/2026;1234,50;Supermercado;Necessidades básicas;Despesa;"compra; do ""mês""";101');
    expect(linhas[2]).toContain(';-0,40;');
    expect(linhas[3]).toContain(';Sem categoria;Sem categoria;');
  });

  it('formata datas', () => {
    expect(dataBr('2026-01-05')).toBe('05/01/2026');
  });

  it('protege contra injeção de fórmula (texto que começa com = + - @ tab ou retorno)', () => {
    for (const t of ['=1+1', '+5', '-cmd', '@SUM(A1)', '\tx', '\rx']) expect(protegerTexto(t)).toBe(`'${t}`);
    expect(protegerTexto('normal')).toBe('normal');
    const base = basePequena([['2026-03-14', 10, 'Supermercado', '=HYPERLINK("http://x")']]);
    const linha = gerarCsv(base.lancamentos, base.categorias).trim().split('\r\n')[1]!;
    expect(linha).toContain(`;"'=HYPERLINK(""http://x"")";`);
    expect(linha).toContain(';10,00;'); // números negativos/positivos não são alterados
  });

  it('lançamento criado no app sai com "Linha na planilha" vazia (não 0)', () => {
    const base = basePequena([['2026-03-14', -5, 'Supermercado']]);
    const doApp = base.lancamentos.map((l) => ({ ...l, linha: 0, id: 'A-1' }));
    const linha = gerarCsv(doApp, base.categorias).trim().split('\r\n')[1]!;
    expect(linha.endsWith(';')).toBe(true);
    expect(linha).toContain(';-5,00;');
  });
});
