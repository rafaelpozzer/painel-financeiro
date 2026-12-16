import { describe, expect, it } from 'vitest';
import type { Orcamento, SnapshotPatrimonio } from '../../src/data/tipos';
import { aplicarEdicao, execucaoOrcamento, gastoTipicoAposODia, rendaReal, somaPercentuais } from '../../src/metrics/orcamento';
import {
  evolucaoPatrimonio,
  gastoMedioMensal,
  mesesDeReserva,
  resumoPatrimonio,
  riquezaAtual,
  seriePatrimonio,
  composicaoPatrimonio,
  resumoPatrimonioNoPeriodo,
} from '../../src/metrics/patrimonio';
import { baseFalsa, basePequena, c } from './auxiliar';

const ORC: Orcamento = {
  percentuais: { 'necessidades básicas': 0.55, investimentos: 0.15, 'longo prazo': 0.1, educação: 0.1, lazer: 0.1 },
  nomesTipos: {
    'necessidades básicas': 'Necessidades Básicas', investimentos: 'Investimentos',
    'longo prazo': 'Longo Prazo', educação: 'Educação', lazer: 'Lazer',
  },
  rendaPrevistaCentavos: c(10000),
  dividasCentavos: c(1000),
};

describe('orçamento', () => {
  const base = basePequena([
    ['2026-12-02', 3000, 'Aluguel'],
    ['2026-12-05', 1000, 'Supermercado'],
    ['2026-12-10', 800, 'Entretenimento mensal'],
    ['2026-12-11', 1000, 'Liberdade Financeira'],
    ['2026-11-10', 5000, 'Aluguel'],
  ]);

  it('planejado = (renda − dívidas) × %', () => {
    expect(rendaReal(ORC)).toBe(c(9000));
    expect(somaPercentuais(ORC)).toBeCloseTo(1);
    const ex = execucaoOrcamento(base, ORC, '2026-11', '2026-12-16');
    const nb = ex.itens.find((i) => i.tipoChave === 'necessidades básicas')!;
    expect(nb).toMatchObject({ planejado: c(4950), realizado: c(5000), restante: c(-50), status: 'estourado', projecao: null });
    expect(ex.fracaoDoMes).toBe(1);
  });

  it('mês atual: projeção = gasto até hoje + o típico do resto do mês', () => {
    const ex = execucaoOrcamento(base, ORC, '2026-12', '2026-12-16');
    const item = (k: string) => ex.itens.find((i) => i.tipoChave === k)!;
    expect(ex.fracaoDoMes).toBeCloseTo(16 / 31);
    // Nec. básicas: 4000 de 4950 (81% → atenção). Em novembro o aluguel foi no
    // dia 10 (antes do dia 16), então não há gasto típico depois de hoje:
    // projeção = 4000 (o aluguel não é contado duas vezes).
    expect(item('necessidades básicas')).toMatchObject({ realizado: c(4000), status: 'atencao', projecao: c(4000), statusProjetado: 'atencao' });
    expect(ex.total.projecao).toBe(c(4000 + 800));
    // Lazer: 800 de 900 → atenção.
    expect(item('lazer')).toMatchObject({ planejado: c(900), realizado: c(800), status: 'atencao' });
    expect(item('investimentos')).toMatchObject({ realizado: c(1000), entraNoTotal: false });
    expect(item('longo prazo').entraNoTotal).toBe(false);
  });

  it('sem histórico, projeta pelo ritmo (regra de três)', () => {
    const soDezembro = { ...base, lancamentos: base.lancamentos.filter((l) => l.mes === '2026-12') };
    const nb = execucaoOrcamento(soDezembro, ORC, '2026-12', '2026-12-16').itens.find((i) => i.tipoChave === 'necessidades básicas')!;
    expect(nb.projecao).toBe(c(7750)); // 4000 ÷ (16/31)
    expect(nb.statusProjetado).toBe('estourado');
  });

  it('gasto típico depois do dia: média dos meses anteriores', () => {
    const t = gastoTipicoAposODia(base, '2026-12', 5)!;
    expect(t.get('necessidades básicas')).toBe(c(5000)); // aluguel de 10/11
    expect(gastoTipicoAposODia(base, '2026-11', 5)).toBeNull();
  });

  it('total = só Necessidades + Educação + Lazer (como na planilha)', () => {
    const ex = execucaoOrcamento(base, ORC, '2026-12', '2026-12-16');
    expect(ex.total.planejado).toBe(c(4950 + 900 + 900));
    expect(ex.total.realizado).toBe(c(4800));
    expect(ex.total.status).toBe('ok'); // 4.800 de 6.750 = 71%
  });

  it('edições do app vencem a planilha e são mantidas', () => {
    const editado = aplicarEdicao(ORC, { percentuais: { lazer: 0.05 }, rendaPrevistaCentavos: c(12000) })!;
    expect(editado.percentuais.lazer).toBe(0.05);
    expect(editado.percentuais['necessidades básicas']).toBe(0.55);
    expect(rendaReal(editado)).toBe(c(11000));
    expect(aplicarEdicao(ORC, null)).toBe(ORC);
    expect(aplicarEdicao(null, null)).toBeNull();
  });
});

describe('patrimônio', () => {
  const snap = (mes: string, brl: number | null, usd = 0, cot: number | null = null): SnapshotPatrimonio => ({
    linha: 0,
    mes,
    saldosCentavos: { banco: brl === null ? 0 : c(brl), exterior: c(usd) },
    cotacaoUsd: cot,
    riquezaCentavos: brl === null || brl === 0 ? null : c(brl) + Math.round(c(usd) * (cot ?? 0)),
  });
  const base = basePequena(
    [
      ['2026-02-05', 5000, 'Salário'],
      ['2026-02-10', 2000, 'Aluguel'],
      ['2026-02-11', 1000, 'Liberdade Financeira'],
      ['2026-03-05', 5000, 'Salário'],
      ['2026-03-10', 2000, 'Aluguel'],
      ['2026-04-05', 5000, 'Salário'],
      ['2026-04-10', 4000, 'Aluguel'],
    ],
    {
      contas: [
        { chave: 'banco', nome: 'Banco', moeda: 'BRL', ordem: 0 },
        { chave: 'exterior', nome: 'Exterior', moeda: 'USD', ordem: 1 },
      ],
      patrimonio: [
        snap('2026-01', 20000, 100, 5),  // 20.500
        snap('2026-02', 23000, 100, 5),  // 23.500 (+3.000; poupança 3.000 → rendimento 0)
        snap('2026-03', null),           // sem dado
        snap('2026-04', 28000, 100, 6),  // 28.600 (+5.100 em 2 meses; poupança 3.000+1.000)
      ],
    },
  );

  it('série com contas convertidas para R$ e "sem dado" como null', () => {
    const s = seriePatrimonio(base);
    expect(s.map((p) => p.riqueza)).toEqual([c(20500), c(23500), null, c(28600)]);
    expect(s[3]!.porConta).toEqual({ banco: c(28000), exterior: c(600) });
    expect(s[2]!.porConta.banco).toBeNull();
  });

  it('variação e rendimento estimado = Δ riqueza − poupança', () => {
    const ev = evolucaoPatrimonio(base);
    expect(ev).toEqual([
      { mes: '2026-02', riqueza: c(23500), mesAnterior: '2026-01', meses: 1, variacao: c(3000), aportes: c(1000), poupanca: c(3000), rendimentoEstimado: 0 },
      { mes: '2026-04', riqueza: c(28600), mesAnterior: '2026-02', meses: 2, variacao: c(5100), aportes: 0, poupanca: c(4000), rendimentoEstimado: c(1100) },
    ]);
  });

  it('meses de reserva = riqueza atual ÷ gasto médio dos meses fechados', () => {
    expect(riquezaAtual(base)).toEqual({ mes: '2026-04', riqueza: c(28600) });
    expect(riquezaAtual(base, '2026-03')).toEqual({ mes: '2026-02', riqueza: c(23500) });
    // Hoje em abril: só fev e mar contam (gasto médio 2.000).
    expect(gastoMedioMensal(base, '2026-04-16')).toBe(c(2000));
    expect(mesesDeReserva(base, '2026-04-16')).toBeCloseTo(14.3);
  });

  it('resumo dentro do período escolhido', () => {
    // Mar–abr: parte de fev (23.500, último antes do período) e vai a abr.
    expect(resumoPatrimonioNoPeriodo(base, '2026-03', '2026-04')).toMatchObject({
      inicio: { mes: '2026-02', riqueza: c(23500) },
      atual: { mes: '2026-04', riqueza: c(28600) },
      crescimento: c(5100), poupanca: c(4000), rendimentoEstimado: c(1100),
    });
    // Só janeiro: começa e termina no mesmo ponto.
    expect(resumoPatrimonioNoPeriodo(base, '2026-01', '2026-01')).toMatchObject({ crescimento: 0 });
    // Antes de existir patrimônio: nada.
    expect(resumoPatrimonioNoPeriodo(base, '2025-01', '2025-06')).toBeNull();
  });

  it('composição por conta (dólar convertido)', () => {
    const comp = composicaoPatrimonio(base, '2026-03')!;
    expect(comp.mes).toBe('2026-02');
    expect(comp.contas.map((x) => [x.chave, x.valor])).toEqual([['banco', c(23000)], ['exterior', c(500)]]);
  });

  it('resumo do período', () => {
    expect(resumoPatrimonio(base)).toMatchObject({
      crescimento: c(8100),
      aportes: c(1000),
      poupanca: c(7000),
      rendimentoEstimado: c(1100),
    });
  });
});

describe('planilha falsa: coerência do patrimônio', () => {
  const base = baseFalsa();

  it('rende algo próximo dos ~0,8% a.m. simulados e cresce no período', () => {
    const r = resumoPatrimonio(base)!;
    expect(r.crescimento).toBeGreaterThan(0);
    const ev = evolucaoPatrimonio(base);
    expect(ev.find((e) => e.meses === 2)).toBeDefined(); // o mês "esquecido"
    // Rendimento médio mensal positivo e menor que 2% da riqueza.
    const medio = r.rendimentoEstimado / ev.reduce((s, e) => s + e.meses, 0);
    expect(medio).toBeGreaterThan(0);
    expect(medio / r.atual.riqueza).toBeLessThan(0.02);
  });

  it('cobre alguns meses de gastos', () => {
    const meses = mesesDeReserva(base, '2026-12-16')!;
    expect(meses).toBeGreaterThan(3);
    expect(meses).toBeLessThan(15);
  });
});
