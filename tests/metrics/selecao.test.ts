// Seleção de meses com caixinhas (Todos / ano / mês).
import { describe, expect, it } from 'vitest';
import { alternarGrupo, alternarMes, anosComPatrimonio, estadoDoGrupo, intervaloPatrimonio, mesesDisponiveis, mesesPorAno } from '../../src/metrics/selecao';
import { basePequena } from './auxiliar';

describe('seleção de meses', () => {
  const base = basePequena([['2025-11-10', 100, 'Supermercado'], ['2026-02-03', 50, 'Supermercado']]);

  it('meses disponíveis: do primeiro com dados até hoje, sem buracos', () => {
    expect(mesesDisponiveis(base, '2026-03-05')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03']);
    expect(mesesDisponiveis({ ...base, lancamentos: [] }, '2026-03-05')).toEqual(['2026-03']);
  });

  it('agrupa por ano, o mais recente primeiro', () => {
    expect(mesesPorAno(['2025-11', '2025-12', '2026-01'])).toEqual([
      { ano: '2026', meses: ['2026-01'] },
      { ano: '2025', meses: ['2025-11', '2025-12'] },
    ]);
  });

  it('caixinha do ano: todos, alguns ou nenhum; tocar marca ou desmarca o ano inteiro', () => {
    const ano = ['2025-11', '2025-12'];
    expect(estadoDoGrupo(ano, ['2025-11'])).toBe('alguns');
    expect(alternarGrupo(ano, ['2025-11', '2026-01'])).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(estadoDoGrupo(ano, ['2025-11', '2025-12'])).toBe('todos');
    expect(alternarGrupo(ano, ['2025-11', '2025-12', '2026-01'])).toEqual(['2026-01']);
    expect(estadoDoGrupo(ano, [])).toBe('nenhum');
  });

  it('caixinha do mês', () => {
    expect(alternarMes('2026-01', ['2025-12'])).toEqual(['2025-12', '2026-01']);
    expect(alternarMes('2025-12', ['2025-12', '2026-01'])).toEqual(['2026-01']);
  });
});

describe('período da tela Patrimônio', () => {
  const base = basePequena([['2025-11-10', 100, 'Supermercado']]);
  const comSaldos = {
    ...base,
    patrimonio: [
      { mes: '2024-03', riquezaCentavos: 100, saldos: {}, cotacaoDolar: null },
      { mes: '2025-06', riquezaCentavos: null, saldos: {}, cotacaoDolar: null },
      { mes: '2026-02', riquezaCentavos: 300, saldos: {}, cotacaoDolar: null },
    ],
  } as unknown as typeof base;
  const HOJE = '2026-12-16';

  it('"tudo" vai do primeiro saldo preenchido até hoje', () => {
    expect(intervaloPatrimonio('tudo', comSaldos, HOJE, [])).toEqual({ mesInicio: '2024-03', mesFim: '2026-12' });
  });
  it('ano, últimos 12 e período do topo', () => {
    expect(intervaloPatrimonio('2024', comSaldos, HOJE, [])).toEqual({ mesInicio: '2024-01', mesFim: '2024-12' });
    expect(intervaloPatrimonio('2026', comSaldos, HOJE, [])).toEqual({ mesInicio: '2026-01', mesFim: '2026-12' });
    expect(intervaloPatrimonio('ultimos-12', comSaldos, HOJE, [])).toEqual({ mesInicio: '2026-01', mesFim: '2026-12' });
    expect(intervaloPatrimonio('topo', comSaldos, HOJE, ['2025-01', '2025-05'])).toEqual({ mesInicio: '2025-01', mesFim: '2025-05' });
  });
  it('anos com saldo (sem os meses "sem dado")', () => {
    expect(anosComPatrimonio(comSaldos)).toEqual(['2026', '2024']);
  });
});
