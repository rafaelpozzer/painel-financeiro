import { describe, expect, it } from 'vitest';
import {
  deslocarData,
  descreverPeriodo,
  mesesDoPeriodo,
  periodoDeComparacao,
  periodoDoAtalho,
  periodoParcial,
  quantidadeDeMeses,
} from '../../src/metrics/periodo';

const HOJE = '2026-12-16';

describe('atalhos de período', () => {
  it.each([
    ['este-mes', '2026-12-01', '2026-12-16'],
    ['mes-passado', '2026-11-01', '2026-11-30'],
    ['ultimos-3', '2026-10-01', '2026-12-16'],
    ['ultimos-6', '2026-07-01', '2026-12-16'],
    ['ultimos-12', '2026-01-01', '2026-12-16'],
    ['este-ano', '2026-01-01', '2026-12-16'],
    ['ano-passado', '2025-01-01', '2025-12-31'],
  ] as const)('%s', (atalho, inicio, fim) => {
    expect(periodoDoAtalho(atalho, HOJE)).toEqual({ inicio, fim });
  });

  it('personalizado: meses inteiros, em qualquer ordem, cortado em hoje', () => {
    expect(periodoDoAtalho('personalizado', HOJE, { mesInicio: '2026-05', mesFim: '2026-02' })).toEqual({
      inicio: '2026-02-01',
      fim: '2026-05-31',
    });
    expect(periodoDoAtalho('personalizado', HOJE, { mesInicio: '2026-11', mesFim: '2026-12' }).fim).toBe(HOJE);
    expect(() => periodoDoAtalho('personalizado', HOJE)).toThrow();
  });
});

describe('período de comparação', () => {
  it('mês parcial compara os mesmos dias', () => {
    const p = periodoDoAtalho('este-mes', HOJE);
    expect(periodoDeComparacao(p, 'anterior')).toEqual({ inicio: '2026-11-01', fim: '2026-11-16' });
    expect(periodoDeComparacao(p, 'ano-passado')).toEqual({ inicio: '2025-12-01', fim: '2025-12-16' });
  });

  it('mês fechado compara o mês inteiro (30/nov → 31/out)', () => {
    const p = periodoDoAtalho('mes-passado', HOJE);
    expect(periodoDeComparacao(p, 'anterior')).toEqual({ inicio: '2026-10-01', fim: '2026-10-31' });
  });

  it('vários meses: anterior = mesmo tamanho logo antes', () => {
    const p = periodoDoAtalho('ultimos-3', HOJE);
    expect(periodoDeComparacao(p, 'anterior')).toEqual({ inicio: '2026-07-01', fim: '2026-09-16' });
    expect(periodoDeComparacao(p, 'nenhuma')).toBeNull();
  });

  it('fevereiro e anos bissextos', () => {
    expect(periodoDeComparacao({ inicio: '2024-03-01', fim: '2024-03-31' }, 'anterior')).toEqual({
      inicio: '2024-02-01',
      fim: '2024-02-29',
    });
    expect(deslocarData('2026-03-31', -1)).toBe('2026-02-28');
  });
});

describe('utilidades', () => {
  it('meses do período', () => {
    const p = { inicio: '2025-11-10', fim: '2026-02-03' };
    expect(quantidadeDeMeses(p)).toBe(4);
    expect(mesesDoPeriodo(p)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(periodoParcial(p)).toBe(true);
  });

  it('descrição em português', () => {
    expect(descreverPeriodo({ inicio: '2026-03-01', fim: '2026-03-31' })).toBe('mar/26');
    expect(descreverPeriodo({ inicio: '2026-12-01', fim: '2026-12-16' })).toBe('01/12 a 16/12/26');
    expect(descreverPeriodo({ inicio: '2026-01-01', fim: '2026-06-30' })).toBe('jan/26 – jun/26');
  });
});
