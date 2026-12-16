// Testes do "mês parcial" (mês de hoje ainda em andamento) e da estatística robusta.
import { describe, expect, it } from 'vitest';
import { desvioAbsolutoMediano, mediana } from '../../src/metrics/estatistica';
import {
  diaDeCorte,
  mesesCompletosDoPeriodo,
  mesIncompleto,
  soMesIncompleto,
  terminaEmMesIncompleto,
  ultimoDiaDoMes,
} from '../../src/metrics/mesParcial';
import { periodoDeMeses, periodoDoAtalho } from '../../src/metrics/periodo';

const hoje = '2026-12-16';

describe('mês parcial', () => {
  it('último dia do mês e mês incompleto', () => {
    expect(ultimoDiaDoMes('2026-02')).toBe('2026-02-28');
    expect(mesIncompleto('2026-12', hoje)).toBe(true);
    expect(mesIncompleto('2026-11', hoje)).toBe(false);
    expect(mesIncompleto('2026-12', '2026-12-31')).toBe(false); // último dia: o mês acabou
  });

  it('período que termina no mês em andamento', () => {
    expect(terminaEmMesIncompleto(periodoDoAtalho('este-mes', hoje), hoje)).toBe(true);
    expect(terminaEmMesIncompleto(periodoDoAtalho('ultimos-6', hoje), hoje)).toBe(true);
    expect(terminaEmMesIncompleto(periodoDoAtalho('mes-passado', hoje), hoje)).toBe(false);
    // Período passado cortado no meio do mês (comparação "mesmos dias"): mês já acabou.
    expect(terminaEmMesIncompleto({ inicio: '2026-11-01', fim: '2026-11-16' }, hoje)).toBe(false);
  });

  it('só o mês em andamento, meses completos e dia de corte', () => {
    expect(soMesIncompleto(periodoDoAtalho('este-mes', hoje), hoje)).toBe(true);
    expect(soMesIncompleto(periodoDoAtalho('ultimos-3', hoje), hoje)).toBe(false);
    expect(mesesCompletosDoPeriodo(periodoDoAtalho('ultimos-3', hoje), hoje)).toEqual(['2026-10', '2026-11']);
    expect(diaDeCorte(periodoDeMeses('2026-12', '2026-12'), hoje)).toBe(16);
    expect(diaDeCorte({ inicio: '2026-12-01', fim: '2026-12-10' }, hoje)).toBe(10);
  });
});

describe('estatística robusta', () => {
  it('mediana e desvio absoluto mediano (não se deixam levar por um extremo)', () => {
    expect(mediana([])).toBeNull();
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
    expect(mediana([1, 1, 1, 1_000_000])).toBe(1);
    expect(desvioAbsolutoMediano([1, 2, 3, 4, 100])).toBe(1);
    expect(desvioAbsolutoMediano([])).toBeNull();
  });
});
