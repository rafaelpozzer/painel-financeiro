// Testes das regras de insight: cada regra com uma base pequena feita à mão
// (casos "dispara" e "dados insuficientes"), mais a planilha falsa inteira.
import { describe, expect, it } from 'vitest';
import type { Orcamento, SnapshotPatrimonio } from '../../src/data/tipos';
import { frase, R, textoSimples } from '../../src/insights/apoio';
import { gerarInsights, ordenarInsights } from '../../src/insights/regras';
import { categoriasQueMaisVariaram } from '../../src/insights/regras/categoriasQueMaisVariaram';
import { concentracaoTop3 } from '../../src/insights/regras/concentracaoTop3';
import { custoAssinaturas } from '../../src/insights/regras/custoAssinaturas';
import { investimentos } from '../../src/insights/regras/investimentos';
import { lancamentosAnomalos } from '../../src/insights/regras/lancamentosAnomalos';
import { lazerVsMeta } from '../../src/insights/regras/lazerVsMeta';
import { mesesAtipicos } from '../../src/insights/regras/mesesAtipicos';
import { mesmoMesAnoPassado } from '../../src/insights/regras/mesmoMesAnoPassado';
import { faltaParaEstourar, orcamentoEstourado } from '../../src/insights/regras/orcamento';
import { projecaoFimDoAno } from '../../src/insights/regras/projecaoFimDoAno';
import { rendaExtra } from '../../src/insights/regras/rendaExtra';
import { reservaEmergencia } from '../../src/insights/regras/reservaEmergencia';
import { sazonalidade } from '../../src/insights/regras/sazonalidade';
import { taxaPoupancaVsMedia12m } from '../../src/insights/regras/taxaPoupancaVsMedia12m';
import type { ContextoInsight, Insight } from '../../src/insights/tipos';
import { periodoDeComparacao, periodoDeMeses, periodoDoAtalho, type AtalhoPeriodo } from '../../src/metrics/periodo';
import type { Base } from '../../src/metrics/totais';
import { baseFalsa, basePequena, c } from '../metrics/auxiliar';

type Itens = Parameters<typeof basePequena>[0];

/** Contexto com período em meses (e comparação opcional). */
function ctx(base: Base, mesInicio: string, mesFim: string, hoje: string, comparacao?: [string, string]): ContextoInsight {
  return {
    base,
    periodo: periodoDeMeses(mesInicio, mesFim),
    comparacao: comparacao ? periodoDeMeses(comparacao[0], comparacao[1]) : null,
    hoje,
  };
}

/** Um lançamento por mês, de `inicio` em diante. */
function mensal(inicio: string, meses: number, dia: number, reais: number | ((i: number) => number), fluxo: string): Itens {
  return Array.from({ length: meses }, (_, i) => {
    const [a, m] = inicio.split('-').map(Number) as [number, number];
    const d = new Date(Date.UTC(a, m - 1 + i, dia));
    return [d.toISOString().slice(0, 10), typeof reais === 'number' ? reais : reais(i), fluxo];
  });
}

const ORC: Orcamento = {
  percentuais: { 'necessidades básicas': 0.55, lazer: 0.1, investimentos: 0.15, educação: 0.1, 'longo prazo': 0.1 },
  nomesTipos: { 'necessidades básicas': 'Necessidades Básicas', lazer: 'Lazer', investimentos: 'Investimentos', educação: 'Educação', 'longo prazo': 'Longo Prazo' },
  rendaPrevistaCentavos: c(5000),
  dividasCentavos: 0,
};

describe('apoio e motor', () => {
  it('frase separa valores do texto', () => {
    const f = frase`Gastou ${R(c(10))} em ${'lazer'}.`;
    expect(f).toEqual(['Gastou ', { moeda: 1000 }, ' em lazer.']);
    expect(textoSimples(f)).toBe('Gastou R$10.00 em lazer.');
  });

  it('ordena por |impacto|; empate: alerta > atenção > positivo > info', () => {
    const i = (id: string, impacto: number, severidade: Insight['severidade']): Insight => ({ id, titulo: id, texto: [], impacto, severidade });
    const ordem = ordenarInsights([i('a', 100, 'info'), i('b', -500, 'positivo'), i('c', 100, 'alerta'), i('d', 100, 'atencao')]);
    expect(ordem.map((x) => x.id)).toEqual(['b', 'c', 'd', 'a']);
  });

  it('uma regra com erro não derruba as outras', () => {
    const base = basePequena([]);
    const r = gerarInsights(ctx(base, '2026-01', '2026-01', '2026-01-15'), [
      function quebrada() { throw new Error('ops'); },
      () => ({ id: 'ok', titulo: 'ok', texto: [], severidade: 'info', impacto: 0 }),
    ]);
    expect(r.insights.map((x) => x.id)).toEqual(['ok']);
    expect(r.falhas[0]).toContain('quebrada');
  });
});

describe('taxaPoupancaVsMedia12m', () => {
  // Jan–mar: salário 5000, aluguel 4000 (taxa 20%). Abr: aluguel 2000 (taxa 60%).
  const base = basePequena([
    ...mensal('2026-01', 4, 5, 5000, 'Salário'),
    ...mensal('2026-01', 3, 10, 4000, 'Aluguel'),
    ['2026-04-10', 2000, 'Aluguel'],
  ]);
  it('acima da média → positivo, impacto = Δtaxa × receita', () => {
    const r = taxaPoupancaVsMedia12m(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r.severidade).toBe('positivo');
    expect(r.impacto).toBe(c(2000)); // (0,6 − 0,2) × 5000
  });
  it('menos de 3 meses de histórico → nada', () => {
    expect(taxaPoupancaVsMedia12m(ctx(base, '2026-03', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('categoriasQueMaisVariaram', () => {
  const base = basePequena([
    ['2026-03-05', 500, 'Supermercado'], ['2026-04-05', 1200, 'Supermercado'],
    ['2026-03-06', 100, 'Assinaturas Mensais'], ['2026-04-06', 130, 'Assinaturas Mensais'],
  ]);
  it('aponta a maior mudança em R$', () => {
    const r = categoriasQueMaisVariaram(ctx(base, '2026-04', '2026-04', '2026-05-10', ['2026-03', '2026-03']))!;
    expect(r).toMatchObject({ titulo: 'Supermercado subiu', severidade: 'atencao', impacto: c(700) });
    expect(r.filtro?.categorias).toEqual(['supermercado']);
  });
  it('sem comparação → nada', () => {
    expect(categoriasQueMaisVariaram(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('mesmoMesAnoPassado', () => {
  const base = basePequena([['2025-04-10', 2000, 'Aluguel'], ['2026-04-10', 2500, 'Aluguel']]);
  it('compara com o mesmo mês do ano anterior', () => {
    const r = mesmoMesAnoPassado(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r).toMatchObject({ severidade: 'atencao', impacto: c(500) });
  });
  it('sem dados um ano antes → nada', () => {
    expect(mesmoMesAnoPassado(ctx(base, '2025-04', '2025-04', '2025-05-10'))).toBeNull();
  });
});

describe('orçamento do mês atual', () => {
  const base = basePequena(
    [
      ['2026-11-05', 2000, 'Aluguel'], ['2026-11-25', 1000, 'Supermercado'],
      ['2026-12-05', 2000, 'Aluguel'],
      ['2026-12-08', 700, 'Entretenimento mensal'],          // lazer: 700 de 500
      ['2026-12-09', 2000, 'Liberdade Financeira'],          // investir acima da meta não é problema
    ],
    { orcamento: ORC },
  );
  const contexto = ctx(base, '2026-12', '2026-12', '2026-12-16');
  it('orcamentoEstourado: lazer passou da meta (investimento acima da meta não conta)', () => {
    expect(orcamentoEstourado(contexto)).toMatchObject({ titulo: 'Lazer estourou o orçamento', severidade: 'alerta', impacto: c(200) });
  });
  it('faltaParaEstourar: aluguel feito + mercado típico do fim do mês passa da meta', () => {
    // Nec. básicas: 2000 de 2750; projeção 2000 + 1000 (mercado de 25/11) = 3000.
    expect(faltaParaEstourar(contexto)).toMatchObject({ severidade: 'atencao', impacto: c(250) });
  });
  it('sem orçamento → nada', () => {
    const sem = { ...contexto, base: { ...base, orcamento: null } };
    expect(orcamentoEstourado(sem)).toBeNull();
    expect(faltaParaEstourar(sem)).toBeNull();
  });
});

describe('lancamentosAnomalos', () => {
  const historico: Itens = mensal('2026-01', 5, 10, 100, 'Supermercado');
  it('acha o gasto > média + 2σ da categoria', () => {
    const base = basePequena([...historico, ['2026-06-12', 700, 'Supermercado', 'Churrasco']]);
    const r = lancamentosAnomalos(ctx(base, '2026-06', '2026-06', '2026-07-01'))!;
    expect(r).toMatchObject({ severidade: 'atencao', impacto: c(500) }); // 700 − média 200
    expect(textoSimples(r.texto)).toContain('Churrasco');
  });
  it('menos de 5 lançamentos na categoria → nada', () => {
    const base = basePequena([...historico.slice(0, 3), ['2026-06-12', 700, 'Supermercado']]);
    expect(lancamentosAnomalos(ctx(base, '2026-06', '2026-06', '2026-07-01'))).toBeNull();
  });
});

describe('mesesAtipicos', () => {
  const base = basePequena([...mensal('2026-01', 6, 10, 1000, 'Aluguel'), ['2026-07-10', 5000, 'Aluguel']]);
  it('mês com gasto > média + 2σ', () => {
    const r = mesesAtipicos(ctx(base, '2026-07', '2026-07', '2026-08-15'))!;
    expect(r.severidade).toBe('atencao');
    expect(r.filtro?.periodo).toEqual(periodoDeMeses('2026-07', '2026-07'));
  });
  it('menos de 6 meses fechados → nada', () => {
    expect(mesesAtipicos(ctx(base, '2026-05', '2026-05', '2026-06-15'))).toBeNull();
  });
});

describe('concentracaoTop3', () => {
  it('soma das 3 maiores e economia de 10%', () => {
    const base = basePequena([
      ['2026-04-01', 2000, 'Aluguel'], ['2026-04-02', 1000, 'Supermercado'],
      ['2026-04-03', 500, 'Entretenimento mensal'], ['2026-04-04', 500, 'Educação'],
    ]);
    const r = concentracaoTop3(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r.destaque).toEqual([{ pct: 0.875 }]); // 3500 de 4000
    expect(r.impacto).toBe(c(350));
  });
  it('menos de 3 categorias → nada', () => {
    const base = basePequena([['2026-04-01', 2000, 'Aluguel']]);
    expect(concentracaoTop3(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('lazerVsMeta', () => {
  const itens: Itens = [['2026-04-05', 5000, 'Salário'], ['2026-04-08', 800, 'Entretenimento mensal']];
  it('16% da receita com meta de 10% → alerta', () => {
    const r = lazerVsMeta(ctx(basePequena(itens, { orcamento: ORC }), '2026-04', '2026-04', '2026-05-10'))!;
    expect(r).toMatchObject({ severidade: 'alerta', impacto: c(300) });
  });
  it('sem meta de lazer → nada', () => {
    expect(lazerVsMeta(ctx(basePequena(itens), '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('rendaExtra', () => {
  const base = basePequena([
    ...mensal('2026-01', 3, 5, 5000, 'Salário'),
    ...mensal('2026-01', 3, 20, (i) => 100 * (i + 1), 'Outros (Renda)'),
  ]);
  it('tendência de alta → positivo, impacto = tendência × 12', () => {
    const r = rendaExtra(ctx(base, '2026-01', '2026-03', '2026-04-10'))!;
    expect(r).toMatchObject({ titulo: 'Renda extra em alta', severidade: 'positivo', impacto: c(1200) });
    expect(r.filtro?.categorias).toEqual(['outros (renda)']);
  });
});

describe('reservaEmergencia', () => {
  const snap = (mes: string, reais: number): SnapshotPatrimonio => ({
    linha: 5, mes, saldosCentavos: { banco: c(reais) }, cotacaoUsd: null, riquezaCentavos: c(reais),
  });
  const itens = mensal('2026-01', 3, 10, 2000, 'Aluguel');
  it('menos de 3 meses → alerta, impacto = quanto falta para 6', () => {
    const base = basePequena(itens, { contas: [{ chave: 'banco', nome: 'Banco', moeda: 'BRL', ordem: 0 }], patrimonio: [snap('2026-03', 4000)] });
    const r = reservaEmergencia(ctx(base, '2026-03', '2026-03', '2026-04-10'))!;
    expect(r).toMatchObject({ severidade: 'alerta', impacto: c(12000 - 4000) });
  });
  it('sem patrimônio → nada', () => {
    expect(reservaEmergencia(ctx(basePequena(itens), '2026-03', '2026-03', '2026-04-10'))).toBeNull();
  });
});

describe('investimentos', () => {
  it('investiu 20% da receita → positivo', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário'], ['2026-04-10', 1000, 'Liberdade Financeira']]);
    expect(investimentos(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toMatchObject({ severidade: 'positivo', impacto: c(1000) });
  });
  it('sem aportes nem patrimônio → nada', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário']]);
    expect(investimentos(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('custoAssinaturas', () => {
  it('média mensal × 12', () => {
    const base = basePequena(mensal('2026-01', 3, 7, 50, 'Assinaturas Mensais'));
    expect(custoAssinaturas(ctx(base, '2026-03', '2026-03', '2026-04-10'))).toMatchObject({ impacto: c(600), severidade: 'info' });
  });
  it('sem lançamentos de assinatura → nada', () => {
    const base = basePequena(mensal('2026-01', 3, 7, 50, 'Aluguel'));
    expect(custoAssinaturas(ctx(base, '2026-03', '2026-03', '2026-04-10'))).toBeNull();
  });
});

describe('projecaoFimDoAno', () => {
  const base = basePequena([...mensal('2026-01', 3, 5, 3000, 'Salário'), ...mensal('2026-01', 3, 10, 2000, 'Aluguel')]);
  it('acumulado + média × meses que faltam (incluindo o atual)', () => {
    // 3 × 1000 + 1000 × 9 (abr–dez) = 12.000
    expect(projecaoFimDoAno(ctx(base, '2026-04', '2026-04', '2026-04-10'))).toMatchObject({ impacto: c(12000), severidade: 'positivo' });
  });
  it('menos de 3 meses fechados no ano → nada', () => {
    expect(projecaoFimDoAno(ctx(base, '2026-03', '2026-03', '2026-03-10'))).toBeNull();
  });
});

describe('sazonalidade', () => {
  // 18 meses a 1000, mas agosto custa 3000.
  const base = basePequena(mensal('2025-01', 18, 10, (i) => (i % 12 === 7 ? 3000 : 1000), 'Aluguel'));
  it('agosto é o mês mais caro e está chegando → atenção', () => {
    const r = sazonalidade(ctx(base, '2026-07', '2026-07', '2026-07-10'))!;
    expect(r.severidade).toBe('atencao');
    expect(textoSimples(r.texto)).toContain('agosto');
  });
  it('menos de 12 meses → nada', () => {
    expect(sazonalidade(ctx(base, '2025-07', '2025-07', '2025-08-10'))).toBeNull();
  });
});

describe('planilha falsa', () => {
  const base = baseFalsa();
  const hoje = '2026-12-16';
  it.each<AtalhoPeriodo>(['ultimos-6', 'este-mes', 'mes-passado', 'este-ano', 'ultimos-12'])('%s: ao menos 8 insights, sem falhas', (atalho) => {
    const periodo = periodoDoAtalho(atalho, hoje);
    const r = gerarInsights({ base, periodo, comparacao: periodoDeComparacao(periodo, 'anterior'), hoje });
    expect(r.falhas).toEqual([]);
    expect(r.insights.length).toBeGreaterThanOrEqual(8);
    // Ids únicos e todos com texto.
    expect(new Set(r.insights.map((i) => i.id)).size).toBe(r.insights.length);
    expect(r.insights.every((i) => i.texto.length > 0)).toBe(true);
  });

  it('o gasto anômalo de agosto (geladeira) aparece', () => {
    const periodo = periodoDeMeses('2026-08', '2026-08');
    const r = lancamentosAnomalos({ base, periodo, comparacao: null, hoje })!;
    expect(textoSimples(r.texto)).toContain('Geladeira');
  });
});
