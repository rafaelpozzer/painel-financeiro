// Testes das métricas das telas (Resumo e tabela Mensal).
import { describe, expect, it } from 'vitest';
import { dadosResumo } from '../../src/metrics/resumo';
import { tabelaMensal } from '../../src/metrics/tabelaMensal';
import { baseFalsa, basePequena, c } from './auxiliar';

describe('Resumo', () => {
  const base = basePequena([
    ['2026-01-05', 5000, 'Salário'],
    ['2026-01-10', 2000, 'Aluguel'],
    ['2026-02-05', 5000, 'Salário'],
    ['2026-02-10', 2500, 'Aluguel'],
    ['2026-02-11', 500, 'Liberdade Financeira'],
  ]);
  const r = dadosResumo(
    base,
    { inicio: '2026-02-01', fim: '2026-02-28' },
    { inicio: '2026-01-01', fim: '2026-01-31' },
  );
  const card = (k: string) => r.cards.find((x) => x.chave === k)!;

  it('cards com variação', () => {
    expect(card('gastos')).toMatchObject({ valor: c(2500), variacao: { delta: c(500), pct: 0.25 }, subirEhBom: false });
    expect(card('poupanca').valor).toBe(c(2500));
    expect(card('taxaPoupanca').valor).toBeCloseTo(0.5);
    expect(card('taxaPoupanca').variacao!.delta).toBeCloseTo(-0.1); // −10 p.p.
    expect(card('taxaPoupanca').variacao!.pct).toBeNull();
    expect(card('investido').classificacoes).toEqual(['Investimentos']);
  });

  it('gráfico tem no mínimo 6 meses, terminando no fim do período', () => {
    expect(r.meses).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
    expect(r.barras.at(-1)).toEqual({ mes: '2026-02', receita: c(5000), gastos: c(2500) });
    expect(r.saldoAcumulado.at(-1)!.valor).toBe(c(3000 + 2500));
  });

  it('sem comparação, sem variação', () => {
    const s = dadosResumo(base, { inicio: '2026-02-01', fim: '2026-02-28' }, null);
    expect(s.cards.every((x) => x.variacao === null)).toBe(true);
  });
});

describe('tabela Mensal (estrutura da aba Mensal)', () => {
  const base = baseFalsa();
  const t = tabelaMensal(base, ['2026-01', '2026-02']);
  const secao = (titulo: string) => t.secoes.find((s) => s.titulo === titulo)!;

  it('tem as seções da planilha, na ordem', () => {
    expect(t.secoes.map((s) => s.titulo)).toEqual([
      'Receitas', 'Necessidades básicas', 'Lazer', 'Investimentos', 'Reservas Mensais',
    ]);
  });

  it('linhas vêm da TabDespesas, com totais e indicadores', () => {
    expect(secao('Receitas').linhas.map((l) => l.nome)).toEqual(['Outros (Renda)', 'Salário', 'Receita Total']);
    expect(secao('Necessidades básicas').linhas).toHaveLength(22 + 2);
    expect(secao('Lazer').linhas.map((l) => l.nome).slice(-2)).toEqual(['Despesas Não Essenciais', 'Despesas Não Essenciais/Receita']);
    expect(secao('Investimentos').linhas.map((l) => l.nome)).toEqual([
      'Educação', 'Longo prazo', 'Liberdade Financeira', 'Reserva de Emergência',
    ]);
    const nec = secao('Necessidades básicas').linhas.find((l) => l.nome === 'Necessidades Básicas')!;
    expect(nec.valores[1]).toBe(c(5811)); // fevereiro conferido à mão
    const gastos = secao('Reservas Mensais').linhas[0]!;
    expect(gastos.valores[1]).toBe(c(7524.3));
  });

  it('"Sem categoria" aparece só quando existe', () => {
    // O "Pet shop" da planilha falsa é de dez/2025.
    const comPet = tabelaMensal(base, ['2025-12']);
    expect(comPet.secoes.map((s) => s.titulo)).toContain('Sem categoria');
  });
});
