import { describe, expect, it } from 'vitest';
import { dataBr, gerarCsv } from '../../src/data/csv';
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
});
