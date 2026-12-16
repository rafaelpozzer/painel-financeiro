// Critério de pronto da Fase 2: os totais do app batem com as fórmulas da
// aba Mensal. Duas conferências independentes:
// 1. Os 12 meses de 2026 contra os valores que o EXCEL calculou ao abrir a
//    planilha falsa (copiados da aba Mensal em 16/12/2026).
// 2. Fevereiro e agosto de 2026 contra a soma feita À MÃO
//    (detalhada em docs/conferencia-mensal.md).
import { beforeAll, describe, expect, it } from 'vitest';
import { visaoMensal, type Base, type LinhaMensal } from '../../src/metrics/totais';
import { baseFalsa, c } from './auxiliar';

// Aba Mensal do Excel, colunas D..O (dez/26 → jan/26), em reais.
const MESES = ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06', '2026-05', '2026-04', '2026-03', '2026-02', '2026-01'];
const EXCEL = {
  receitaTotal: [7632, 11448, 7632, 7632, 7632, 7632, 8745.95, 7632, 7632, 12394.93, 7632, 7632],
  necessidadesBasicas: [4583.91, 5541.3, 5516.27, 5836.33, 9303.6, 5366.46, 5410.07, 5185.83, 5259.33, 8070.59, 5811, 5394.17],
  naoEssenciais: [1250.42, 663.71, 1017.9, 630.06, 718.32, 1512.67, 950.92, 1041.97, 971.58, 1098.19, 834.41, 4953.8],
  educacao: [0, 72.64, 0, 239.4, 0, 0, 0, 189.11, 0, 213.46, 578.89, 0],
  longoPrazo: [300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300],
  liberdadeFinanceira: [2000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 2000, 1000, 1000],
  reservaEmergencia: [200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200],
  totalGastos: [6134.33, 6577.65, 6834.17, 7005.79, 10321.92, 7179.13, 6660.99, 6716.91, 6530.91, 9682.24, 7524.3, 10647.97],
};

let base: Base;
let linhas: Map<string, LinhaMensal>;

beforeAll(() => {
  base = baseFalsa();
  linhas = new Map(visaoMensal(base, MESES).map((l) => [l.mes, l]));
});

describe('visão Mensal × aba Mensal calculada pelo Excel (12 meses)', () => {
  it.each(MESES.map((m, i) => [m, i] as const))('%s', (mes, i) => {
    const l = linhas.get(mes)!;
    const cat = (nome: string) => l.totais.porCategoria[nome] ?? 0;
    expect(l.receitaTotal).toBe(c(EXCEL.receitaTotal[i]!));
    expect(l.necessidadesBasicas).toBe(c(EXCEL.necessidadesBasicas[i]!));
    expect(l.naoEssenciais).toBe(c(EXCEL.naoEssenciais[i]!));
    expect(l.educacao).toBe(c(EXCEL.educacao[i]!));
    expect(l.longoPrazo).toBe(c(EXCEL.longoPrazo[i]!));
    expect(cat('liberdade financeira')).toBe(c(EXCEL.liberdadeFinanceira[i]!));
    expect(cat('reserva de emergência')).toBe(c(EXCEL.reservaEmergencia[i]!));
    expect(l.totalGastos).toBe(c(EXCEL.totalGastos[i]!));
    // Fórmulas derivadas da aba Mensal:
    expect(l.poupanca).toBe(c(EXCEL.receitaTotal[i]!) - c(EXCEL.totalGastos[i]!));   // D8 − D58
    expect(l.reservaEmergenciaEstimada).toBe(6 * c(EXCEL.totalGastos[i]!));           // D58 × 6
    expect(l.essenciaisSobreReceita).toBeCloseTo(EXCEL.necessidadesBasicas[i]! / EXCEL.receitaTotal[i]!, 10);
    expect(l.naoEssenciaisSobreReceita).toBeCloseTo(EXCEL.naoEssenciais[i]! / EXCEL.receitaTotal[i]!, 10);
  });
});

describe('conferência à mão (docs/conferencia-mensal.md)', () => {
  it('fevereiro/2026', () => {
    expect(linhas.get('2026-02')).toMatchObject({
      receitaTotal: c(7632),
      necessidadesBasicas: c(5811),
      naoEssenciais: c(834.41),
      educacao: c(578.89),
      longoPrazo: c(300),
      investimentos: c(1200),
      totalGastos: c(7524.3),
      poupanca: c(107.7),
      reservaEmergenciaEstimada: c(45145.8),
    });
    expect(linhas.get('2026-02')!.essenciaisSobreReceita).toBeCloseTo(0.7614, 4);
    expect(linhas.get('2026-02')!.naoEssenciaisSobreReceita).toBeCloseTo(0.1093, 4);
  });

  it('agosto/2026 (com a geladeira de R$ 3.800)', () => {
    expect(linhas.get('2026-08')).toMatchObject({
      receitaTotal: c(7632),
      necessidadesBasicas: c(9303.6),
      naoEssenciais: c(718.32),
      educacao: 0,
      longoPrazo: c(300),
      investimentos: c(1200),
      totalGastos: c(10321.92),
      poupanca: c(-2689.92),
    });
    expect(linhas.get('2026-08')!.totais.porCategoria['extras (casa)']).toBe(c(3800));
  });
});
