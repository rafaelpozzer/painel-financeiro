// Testes das métricas com bases pequenas montadas à mão.
import { describe, expect, it } from 'vitest';
import { anoVsAno } from '../../src/metrics/anoVsAno';
import { distribuicaoDoTipo, distribuicaoPorTipo, rankingCategorias } from '../../src/metrics/categorias';
import { variacao } from '../../src/metrics/comparacao';
import { desvioPadrao, media, tendenciaLinear } from '../../src/metrics/estatistica';
import { filtrarLancamentos, ordenarLancamentos, quantidadeDeFiltros, totalDosLancamentos } from '../../src/metrics/filtros';
import { receitasPorMes, resumoReceitas, tendenciaRendaExtra } from '../../src/metrics/receitas';
import { saldoAcumulado, totaisDe, totaisDoPeriodo } from '../../src/metrics/totais';
import { basePequena, c } from './auxiliar';

// Dois meses simples para conferir as regras.
const base = basePequena([
  ['2026-01-05', 5000, 'Salário'],
  ['2026-01-10', 1500, 'Aluguel'],
  ['2026-01-12', 800, 'Supermercado', 'compra do mês'],
  ['2026-01-15', -50, 'Supermercado', 'Estorno de produto'],
  ['2026-01-20', 200, 'Entretenimento mensal', 'show'],
  ['2026-01-21', 300, 'Longo prazo'],
  ['2026-01-22', 1000, 'Liberdade Financeira'],
  ['2026-01-23', 99, 'Pet shop', 'ração'],
  ['2026-02-05', 5000, 'Salário'],
  ['2026-02-06', 1000, 'Outros (Renda)', 'Freela'],
  ['2026-02-10', 1500, 'Aluguel'],
  ['2026-02-12', 600, 'Supermercado'],
  ['2026-02-20', 500, 'Entretenimento mensal'],
  ['2026-02-21', 300, 'Longo prazo'],
  ['2026-02-22', -200, 'Liberdade Financeira', 'Resgate'],
]);
const JAN = { inicio: '2026-01-01', fim: '2026-01-31' };
const FEV = { inicio: '2026-02-01', fim: '2026-02-28' };

describe('totais', () => {
  it('aplica as regras da aba Mensal', () => {
    const t = totaisDoPeriodo(base, JAN);
    expect(t.receita).toBe(c(5000));
    // Gastos = 1500 + (800 − 50 estorno) + 200 + 300 (Longo Prazo); investimento fora.
    expect(t.gastos).toBe(c(2750));
    expect(t.investido).toBe(c(1000));
    expect(t.poupanca).toBe(c(2250));
    expect(t.taxaPoupanca).toBeCloseTo(0.45);
    expect(t.sobraNaoInvestida).toBe(c(1250));
    expect(t.semCategoria).toBe(c(99)); // "Pet shop" fica de fora e à parte
    expect(t.porTipo['necessidades básicas']).toBe(c(2250));
    expect(t.porCategoria['supermercado']).toBe(c(750));
    expect(t.quantidade).toBe(8);
  });

  it('resgate (investimento negativo) reduz o aporte', () => {
    expect(totaisDoPeriodo(base, FEV).investido).toBe(c(-200));
  });

  it('sem receita, a taxa de poupança é null', () => {
    expect(totaisDe([]).taxaPoupanca).toBeNull();
  });

  it('saldo acumulado soma a poupança mês a mês', () => {
    expect(saldoAcumulado(base, ['2026-01', '2026-02'])).toEqual([
      { mes: '2026-01', valor: c(2250) },
      { mes: '2026-02', valor: c(2250 + 6000 - 2900) },
    ]);
    // Mesmo pedindo só fevereiro, janeiro entra no acumulado.
    expect(saldoAcumulado(base, ['2026-02'])[0]!.valor).toBe(c(5350));
  });
});

describe('comparação', () => {
  it('variação em R$ e %', () => {
    expect(variacao(120, 100)).toEqual({ atual: 120, anterior: 100, delta: 20, pct: 0.2 });
    expect(variacao(50, 0).pct).toBeNull();
    expect(variacao(-50, -100).pct).toBe(0.5);
  });
});

describe('para onde vai o dinheiro', () => {
  const tJan = totaisDoPeriodo(base, JAN);
  const tFev = totaisDoPeriodo(base, FEV);

  it('distribuição por tipo, maior primeiro, com participação', () => {
    const d = distribuicaoPorTipo(base, tJan);
    expect(d.map((f) => [f.nome, f.valor])).toEqual([
      ['Necessidades básicas', c(2250)],
      ['Longo Prazo', c(300)],
      ['Lazer', c(200)],
    ]);
    expect(d[0]!.participacao).toBeCloseTo(2250 / 2750);
  });

  it('drill-down: categorias de um tipo', () => {
    expect(distribuicaoDoTipo(base, tJan, 'necessidades básicas').map((f) => f.nome)).toEqual(['Aluguel', 'Supermercado']);
  });

  it('ranking com variação vs. comparação', () => {
    const r = rankingCategorias(base, tFev, tJan);
    const entret = r.find((i) => i.nome === 'Entretenimento mensal')!;
    expect(entret.variacao).toMatchObject({ delta: c(300), pct: 1.5 });
    expect(r.find((i) => i.nome === 'Supermercado')!.variacao!.delta).toBe(c(-150));
    expect(r.map((i) => i.nome)).not.toContain('Salário'); // só gastos
  });
});

describe('receitas', () => {
  it('salário × renda extra', () => {
    const r = resumoReceitas(base, totaisDoPeriodo(base, FEV));
    expect(r).toMatchObject({ total: c(6000), salario: c(5000), extra: c(1000) });
    expect(r.participacaoExtra).toBeCloseTo(1 / 6);
    expect(r.porFonte.map((f) => f.nome)).toEqual(['Salário', 'Outros (Renda)']);
  });

  it('evolução e tendência da renda extra', () => {
    const meses = receitasPorMes(base, ['2026-01', '2026-02']);
    expect(meses.map((m) => m.extra)).toEqual([0, c(1000)]);
    expect(tendenciaRendaExtra(base, ['2026-01', '2026-02'])).toBeNull(); // < 3 meses
    expect(tendenciaRendaExtra(base, ['2026-01', '2026-02', '2026-03'])).toBeCloseTo(0);
  });
});

describe('filtros da lista de lançamentos', () => {
  const todos = base.lancamentos;

  it('busca na observação sem acento nem maiúscula', () => {
    expect(filtrarLancamentos(todos, { busca: 'ESTORNO' }).map((l) => l.observacao)).toEqual(['Estorno de produto']);
    expect(filtrarLancamentos(todos, { busca: 'racao' })).toHaveLength(1);
  });

  it('combina tipo, categoria, classificação, valor e período', () => {
    expect(filtrarLancamentos(todos, { tipos: ['lazer'] })).toHaveLength(2);
    expect(filtrarLancamentos(todos, { categorias: ['sem categoria'] })).toHaveLength(1);
    expect(filtrarLancamentos(todos, { classificacoes: ['Receita'], periodo: FEV })).toHaveLength(2);
    const faixa = filtrarLancamentos(todos, { valorMin: c(500), valorMax: c(1000) });
    expect(faixa.map((l) => l.valorCentavos).sort((a, b) => a - b)).toEqual([c(500), c(600), c(800), c(1000), c(1000)]);
    expect(totalDosLancamentos(faixa)).toBe(c(3900));
  });

  it('ordena e conta filtros ativos', () => {
    const ord = ordenarLancamentos(todos, 'valor', 'desc');
    expect(ord[0]!.valorCentavos).toBe(c(5000));
    expect(ord.at(-1)!.valorCentavos).toBe(c(-200));
    expect(quantidadeDeFiltros({ busca: 'x', valorMin: 1, tipos: [] })).toBe(2);
  });
});

describe('ano × ano', () => {
  it('meses fora do histórico ficam null, não zero', () => {
    const { atual, anterior } = anoVsAno(base, 2026, { tipo: 'metrica', chave: 'gastos' });
    expect(atual.valores.slice(0, 3)).toEqual([c(2750), c(2900), null]);
    expect(anterior.valores.every((v) => v === null)).toBe(true);
    const cat = anoVsAno(base, 2026, { tipo: 'categoria', chave: 'aluguel' });
    expect(cat.atual.valores[1]).toBe(c(1500));
  });
});

describe('estatística', () => {
  it('média, desvio-padrão amostral e tendência', () => {
    expect(media([])).toBeNull();
    expect(media([1, 2, 3])).toBe(2);
    expect(desvioPadrao([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
    expect(desvioPadrao([1])).toBeNull();
    expect(tendenciaLinear([10, 20, 30])).toEqual({ inclinacao: 10, intercepto: 10 });
  });
});
