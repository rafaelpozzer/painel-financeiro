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
import { lancamentosAnomalos, limiteRobusto } from '../../src/insights/regras/lancamentosAnomalos';
import { lazerVsMeta } from '../../src/insights/regras/lazerVsMeta';
import { mesesAtipicos } from '../../src/insights/regras/mesesAtipicos';
import { mesmoMesAnoPassado } from '../../src/insights/regras/mesmoMesAnoPassado';
import { faltaParaEstourar, orcamentoEstourado } from '../../src/insights/regras/orcamento';
import { projecaoFimDoAno } from '../../src/insights/regras/projecaoFimDoAno';
import { rendaExtra } from '../../src/insights/regras/rendaExtra';
import { reservaEmergencia } from '../../src/insights/regras/reservaEmergencia';
import { semCategoria } from '../../src/insights/regras/semCategoria';
import { sazonalidade } from '../../src/insights/regras/sazonalidade';
import { taxaPoupancaVsMedia12m } from '../../src/insights/regras/taxaPoupancaVsMedia12m';
import type { ContextoInsight, Insight } from '../../src/insights/tipos';
import { periodoDeComparacao, periodoDeMeses, periodoDeSelecao, periodoDoAtalho, type AtalhoPeriodo } from '../../src/metrics/periodo';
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

  it('ordena pela gravidade (alerta > atenção > positivo > info) e depois por |impacto|', () => {
    const i = (id: string, impacto: number, severidade: Insight['severidade']): Insight => ({ id, titulo: id, texto: [], impacto, severidade });
    const ordem = ordenarInsights([
      i('a', 100, 'info'), i('b', -500, 'positivo'), i('c', 100, 'alerta'), i('d', 100, 'atencao'),
      i('e', 900_000, 'info'), i('f', -300, 'alerta'),
    ]);
    // Um alerta pequeno nunca fica atrás de uma informação grande.
    expect(ordem.map((x) => x.id)).toEqual(['f', 'c', 'd', 'b', 'e', 'a']);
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
  // Jan–mar: salário 5000 (dia 5), aluguel 4000 (dia 10) → taxa 20%. Abr: aluguel 2000 (taxa 60%).
  const base = basePequena([
    ...mensal('2026-01', 4, 5, 5000, 'Salário'),
    ...mensal('2026-01', 3, 10, 4000, 'Aluguel'),
    ['2026-04-10', 2000, 'Aluguel'],
  ]);
  it('acima da média → positivo, impacto = Δtaxa × receita (por mês)', () => {
    const r = taxaPoupancaVsMedia12m(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r.severidade).toBe('positivo');
    expect(r.impacto).toBe(c(2000)); // (0,6 − 0,2) × 5000
  });
  it('menos de 3 meses de histórico → nada', () => {
    expect(taxaPoupancaVsMedia12m(ctx(base, '2026-03', '2026-04', '2026-05-10'))).toBeNull();
  });
  it('mês em andamento: compara com os MESMOS DIAS dos meses anteriores', () => {
    // Em 08/04 só o salário entrou (o aluguel é dia 10). Nos meses anteriores,
    // até o dia 8, também: a taxa é a mesma (100%), não "80 p.p. acima".
    const hoje = '2026-04-08';
    const r = taxaPoupancaVsMedia12m({ base, periodo: periodoDoAtalho('este-mes', hoje), comparacao: null, hoje })!;
    expect(r.impacto).toBe(0);
    expect(textoSimples(r.texto)).toContain('mesmos dias');
  });
  it('histórico usa a taxa AGREGADA (Σ poupança ÷ Σ receita), não a média das taxas', () => {
    // Jan 90% (receita pequena), fev e mar 0% → média das taxas 30%, agregada 900/21000 ≈ 4,3%.
    const b = basePequena([
      ['2026-01-05', 1000, 'Salário'], ['2026-01-10', 100, 'Aluguel'],
      ['2026-02-05', 10000, 'Salário'], ['2026-02-10', 10000, 'Aluguel'],
      ['2026-03-05', 10000, 'Salário'], ['2026-03-10', 10000, 'Aluguel'],
      ['2026-04-05', 10000, 'Salário'], ['2026-04-10', 9000, 'Aluguel'], // 10%
    ]);
    const r = taxaPoupancaVsMedia12m(ctx(b, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r.severidade).toBe('positivo');
    expect(r.impacto).toBe(Math.round((0.1 - 900 / 21000) * c(10000)));
  });
  it('receita ≤ 0 no período (só estorno) → nada', () => {
    const b = basePequena([...base.lancamentos.map((l) => [l.data, l.valorCentavos / 100, l.fluxo] as Itens[number]),
      ['2026-05-05', -100, 'Salário'], ['2026-05-10', 50, 'Aluguel']]);
    expect(taxaPoupancaVsMedia12m(ctx(b, '2026-05', '2026-05', '2026-06-10'))).toBeNull();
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
  it('compara com o mesmo mês do ano anterior', () => {
    const base = basePequena([['2025-03-10', 2000, 'Aluguel'], ['2025-04-10', 2000, 'Aluguel'], ['2026-04-10', 2500, 'Aluguel']]);
    const r = mesmoMesAnoPassado(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r).toMatchObject({ severidade: 'atencao', impacto: c(500) });
  });
  it('sem dados um ano antes → nada', () => {
    const base = basePequena([['2025-04-10', 2000, 'Aluguel'], ['2026-04-10', 2500, 'Aluguel']]);
    expect(mesmoMesAnoPassado(ctx(base, '2025-04', '2025-04', '2025-05-10'))).toBeNull();
  });
  it('a planilha começou no meio daquele mês → nada (mês incompleto)', () => {
    const base = basePequena([['2025-04-10', 2000, 'Aluguel'], ['2026-04-10', 2500, 'Aluguel']]);
    expect(mesmoMesAnoPassado(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
  it('mês em andamento: os mesmos dias do ano passado sem lançamento → nada', () => {
    const base = basePequena([['2025-03-01', 100, 'Aluguel'], ['2025-04-20', 2000, 'Aluguel'], ['2026-04-03', 2500, 'Aluguel']]);
    expect(mesmoMesAnoPassado(ctx(base, '2026-04', '2026-04', '2026-04-05'))).toBeNull();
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
    const r = faltaParaEstourar(contexto)!;
    expect(r).toMatchObject({ severidade: 'atencao', impacto: c(250) });
    expect(textoSimples(r.texto)).toContain('padrão de gastos');
  });
  it('sem orçamento → nada', () => {
    const sem = { ...contexto, base: { ...base, orcamento: null } };
    expect(orcamentoEstourado(sem)).toBeNull();
    expect(faltaParaEstourar(sem)).toBeNull();
  });
  it('sem histórico e antes do dia 7: não prevê estouro', () => {
    const b = basePequena([['2026-12-02', 2000, 'Aluguel']], { orcamento: ORC });
    expect(faltaParaEstourar(ctx(b, '2026-12', '2026-12', '2026-12-03'))).toBeNull();
  });
  it('sem histórico, a partir do dia 7: usa o ritmo e diz isso', () => {
    const b = basePequena([['2026-12-02', 2000, 'Aluguel']], { orcamento: ORC });
    const r = faltaParaEstourar(ctx(b, '2026-12', '2026-12', '2026-12-10'))!;
    expect(textoSimples(r.texto)).toContain('No ritmo de gastos até hoje');
  });
});

describe('lancamentosAnomalos', () => {
  const historico: Itens = mensal('2025-10', 8, 10, 100, 'Supermercado'); // 8 × R$ 100 (out/25–mai/26)
  it('acha o gasto muito acima do valor típico (mediana) da categoria', () => {
    const base = basePequena([...historico, ['2026-06-12', 700, 'Supermercado', 'Churrasco']]);
    const r = lancamentosAnomalos(ctx(base, '2026-06', '2026-06', '2026-07-01'))!;
    expect(r).toMatchObject({ severidade: 'atencao', impacto: c(600) }); // 700 − típico 100
    expect(textoSimples(r.texto)).toContain('Churrasco');
  });
  it('menos de 8 lançamentos na categoria → nada', () => {
    const base = basePequena([...historico.slice(0, 7), ['2026-06-12', 700, 'Supermercado']]);
    expect(lancamentosAnomalos(ctx(base, '2026-06', '2026-06', '2026-07-01'))).toBeNull();
  });
  it('oito de R$ 100 + um de R$ 100.000 → marcado', () => {
    const base = basePequena([...historico, ['2026-06-12', 100000, 'Supermercado']]);
    expect(lancamentosAnomalos(ctx(base, '2026-06', '2026-06', '2026-07-01'))).toMatchObject({ impacto: c(99900) });
  });
  it('o próprio lançamento não entra na base: dois valores enormes não se escondem', () => {
    // Com média + 2σ de TODOS (incluindo eles), nenhum dos dois passaria do limite.
    const base = basePequena([...historico, ['2026-06-12', 100000, 'Supermercado'], ['2026-06-20', 100000, 'Supermercado']]);
    expect(lancamentosAnomalos(ctx(base, '2026-06', '2026-06', '2026-07-01'))?.titulo).toBe('2 gastos fora do padrão');
  });
  it('limite robusto: valor quase fixo exige ~3,4× o típico', () => {
    const lim = limiteRobusto(Array(8).fill(c(100)))!;
    expect(lim.tipico).toBeCloseTo(c(100));
    expect(lim.limite / lim.tipico).toBeCloseTo(Math.exp(3.5 * 0.35), 5);
    expect(limiteRobusto(Array(7).fill(c(100)))).toBeNull();
  });
});

describe('mesesAtipicos', () => {
  const base = basePequena([...mensal('2026-01', 6, 10, 1000, 'Aluguel'), ['2026-07-10', 5000, 'Aluguel']]);
  it('mês com gasto > média + 2σ dos OUTROS meses', () => {
    const r = mesesAtipicos(ctx(base, '2026-07', '2026-07', '2026-08-15'))!;
    expect(r.severidade).toBe('atencao');
    expect(r.impacto).toBe(c(4000));
    expect(r.filtro?.periodo).toEqual(periodoDeMeses('2026-07', '2026-07'));
  });
  it('menos de 6 outros meses fechados → nada', () => {
    expect(mesesAtipicos(ctx(base, '2026-05', '2026-05', '2026-06-15'))).toBeNull();
  });
  it('dois meses caros não se escondem um atrás do outro (deixa um de fora)', () => {
    const b = basePequena([...mensal('2026-01', 6, 10, 1000, 'Aluguel'), ['2026-07-10', 5000, 'Aluguel'], ['2026-08-10', 5000, 'Aluguel']]);
    expect(mesesAtipicos(ctx(b, '2026-07', '2026-08', '2026-09-15'))).not.toBeNull();
  });
});

describe('concentracaoTop3', () => {
  const itens: Itens = [
    ['2026-04-01', 2000, 'Aluguel'], ['2026-04-02', 1000, 'Supermercado'],
    ['2026-04-03', 500, 'Entretenimento mensal'], ['2026-04-04', 500, 'Educação'],
  ];
  it('soma das 3 maiores; sugere cortar 10% só do que é cortável', () => {
    const r = concentracaoTop3(ctx(basePequena(itens), '2026-04', '2026-04', '2026-05-10'))!;
    expect(r.destaque).toEqual([{ pct: 0.875 }]); // 3500 de 4000
    // Aluguel e Supermercado são Necessidades básicas: só o Entretenimento entra na sugestão.
    expect(r.impacto).toBe(c(50));
    expect(textoSimples(r.texto)).toContain('Reduzir 10% em Entretenimento mensal');
  });
  it('denominador = categorias positivas (um estorno em outra categoria não passa de 100%)', () => {
    const b = basePequena([...itens, ['2026-04-05', -500, 'Assinaturas Mensais']]);
    expect(concentracaoTop3(ctx(b, '2026-04', '2026-04', '2026-05-10'))!.destaque).toEqual([{ pct: 0.875 }]);
  });
  it('só gastos essenciais/longo prazo no top 3 → sem sugestão de corte', () => {
    const b = basePequena([['2026-04-01', 2000, 'Aluguel'], ['2026-04-02', 1000, 'Supermercado'], ['2026-04-03', 500, 'Longo prazo']]);
    const r = concentracaoTop3(ctx(b, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r.impacto).toBe(0);
    expect(textoSimples(r.texto)).not.toContain('Reduzir');
  });
  it('menos de 3 categorias → nada', () => {
    const base = basePequena([['2026-04-01', 2000, 'Aluguel']]);
    expect(concentracaoTop3(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('lazerVsMeta', () => {
  const itens: Itens = [['2026-04-05', 5000, 'Salário'], ['2026-04-08', 800, 'Entretenimento mensal']];
  // Renda real = 5000 − 1000 de dívidas = 4000 → meta do lazer = 400 por mês.
  const ORC_DIVIDAS: Orcamento = { ...ORC, dividasCentavos: c(1000) };
  it('lazer 60% acima da meta (800 de 500) → alerta', () => {
    const r = lazerVsMeta(ctx(basePequena(itens, { orcamento: ORC }), '2026-04', '2026-04', '2026-05-10'))!;
    expect(r).toMatchObject({ severidade: 'alerta', impacto: c(300) });
  });
  it('usa a renda real do Orçamento, não a receita do mês (não contradiz o orçamento)', () => {
    // Receita alta (8000): 600 = 7,5% da receita, mas a meta é 400 (10% da renda real 4000).
    const b = basePequena([['2026-04-05', 8000, 'Salário'], ['2026-04-08', 600, 'Entretenimento mensal']], { orcamento: ORC_DIVIDAS });
    expect(lazerVsMeta(ctx(b, '2026-04', '2026-04', '2026-05-10'))).toMatchObject({ severidade: 'atencao', impacto: c(200) });
  });
  it('vários meses: meta × número de meses; o mês em andamento fica de fora', () => {
    const b = basePequena([...mensal('2026-02', 3, 8, 400, 'Entretenimento mensal'), ['2026-05-08', 2000, 'Entretenimento mensal']], { orcamento: ORC_DIVIDAS });
    const r = lazerVsMeta(ctx(b, '2026-02', '2026-05', '2026-05-20'))!;
    expect(r).toMatchObject({ severidade: 'positivo', impacto: 0 }); // 1200 de 3 × 400
  });
  it('meses escolhidos não vizinhos: só eles contam (o mês do meio fica de fora)', () => {
    const b = basePequena([['2026-02-08', 400, 'Entretenimento mensal'], ['2026-03-08', 2000, 'Entretenimento mensal'], ['2026-04-08', 400, 'Entretenimento mensal']], { orcamento: ORC_DIVIDAS });
    const periodo = periodoDeSelecao(['2026-02', '2026-04'], '2026-05-10');
    expect(lazerVsMeta({ base: b, periodo, comparacao: null, hoje: '2026-05-10' })).toMatchObject({ severidade: 'positivo', impacto: 0 });
  });
  it('só o mês atual → nada (as regras do orçamento já cuidam dele)', () => {
    expect(lazerVsMeta(ctx(basePequena(itens, { orcamento: ORC }), '2026-04', '2026-04', '2026-04-20'))).toBeNull();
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
  it('tendência de alta → positivo, impacto = tendência por mês', () => {
    const r = rendaExtra(ctx(base, '2026-01', '2026-03', '2026-04-10'))!;
    expect(r).toMatchObject({ titulo: 'Renda extra em alta', severidade: 'positivo', impacto: c(100) });
    expect(r.filtro?.categorias).toEqual(['outros (renda)']);
  });
  it('mês sem nenhum lançamento não conta como "renda extra zero"', () => {
    // Só jan e mar têm dados: 2 meses reais < 3 → nada.
    const b = basePequena([
      ['2026-01-05', 5000, 'Salário'], ['2026-01-20', 100, 'Outros (Renda)'],
      ['2026-03-05', 5000, 'Salário'], ['2026-03-20', 300, 'Outros (Renda)'],
    ]);
    expect(rendaExtra(ctx(b, '2026-01', '2026-03', '2026-04-10'))).toBeNull();
  });
});

describe('reservaEmergencia', () => {
  const snap = (mes: string, reais: number): SnapshotPatrimonio => ({
    linha: 5, mes, saldosCentavos: { banco: c(reais) }, cotacaoUsd: null, riquezaCentavos: c(reais),
  });
  const contas = [{ chave: 'banco', nome: 'Banco', moeda: 'BRL' as const, ordem: 0 }];
  const itens = mensal('2026-01', 3, 10, 2000, 'Aluguel');
  it('menos de 3 meses → alerta, impacto = quanto guardar por mês para completar em 1 ano', () => {
    const base = basePequena(itens, { contas, patrimonio: [snap('2026-03', 4000)] });
    const r = reservaEmergencia(ctx(base, '2026-03', '2026-03', '2026-04-10'))!;
    expect(r).toMatchObject({ severidade: 'alerta', impacto: Math.round(c(12000 - 4000) / 12) });
    expect(textoSimples(r.texto)).toContain('março de 2026');
  });
  it('saldo com mais de 2 meses → atenção, mesmo com a meta cumprida', () => {
    const base = basePequena(itens, { contas, patrimonio: [snap('2026-01', 40000)] });
    const r = reservaEmergencia(ctx(base, '2026-03', '2026-03', '2026-04-10'))!;
    expect(r.severidade).toBe('atencao');
    expect(textoSimples(r.texto)).toContain('janeiro de 2026');
    expect(textoSimples(r.texto)).toContain('3 meses atrás');
  });
  it('sem patrimônio → nada', () => {
    expect(reservaEmergencia(ctx(basePequena(itens), '2026-03', '2026-03', '2026-04-10'))).toBeNull();
  });
});

describe('investimentos', () => {
  it('investiu 20% da receita → positivo; impacto = excesso sobre 10%, por mês', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário'], ['2026-04-10', 1000, 'Liberdade Financeira']]);
    expect(investimentos(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toMatchObject({ severidade: 'positivo', impacto: c(500) });
  });
  it('resgate líquido (aportes negativos) → texto de resgate', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário'], ['2026-04-10', -1000, 'Liberdade Financeira']]);
    const r = investimentos(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r).toMatchObject({ titulo: 'Resgates maiores que os aportes', severidade: 'atencao' });
    expect(textoSimples(r.texto)).toContain('resgatou R$1000.00');
  });
  it('mês em andamento sozinho: só informa, não julga', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário'], ['2026-04-10', 1000, 'Liberdade Financeira']]);
    expect(investimentos(ctx(base, '2026-04', '2026-04', '2026-04-20'))).toMatchObject({ severidade: 'info', impacto: 0 });
  });
  it('sem aportes nem patrimônio → nada', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário']]);
    expect(investimentos(ctx(base, '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('custoAssinaturas', () => {
  it('custo por ano no texto; impacto = custo por mês', () => {
    const base = basePequena(mensal('2026-01', 3, 7, 50, 'Assinaturas Mensais'));
    const r = custoAssinaturas(ctx(base, '2026-03', '2026-03', '2026-04-10'))!;
    expect(r).toMatchObject({ impacto: c(50), severidade: 'info' });
    expect(r.destaque).toEqual([{ moeda: c(600) }, '/ano']);
  });
  it('sem lançamentos de assinatura → nada', () => {
    const base = basePequena(mensal('2026-01', 3, 7, 50, 'Aluguel'));
    expect(custoAssinaturas(ctx(base, '2026-03', '2026-03', '2026-04-10'))).toBeNull();
  });
});

describe('projecaoFimDoAno', () => {
  const base = basePequena([...mensal('2026-01', 3, 5, 3000, 'Salário'), ...mensal('2026-01', 3, 10, 2000, 'Aluguel')]);
  it('acumulado + média × meses não cobertos (incluindo o atual)', () => {
    // 3 × 1000 + 1000 × 9 (abr–dez) = 12.000. Sem ano anterior: impacto 0.
    const r = projecaoFimDoAno(ctx(base, '2026-04', '2026-04', '2026-04-10'))!;
    expect(r).toMatchObject({ destaque: [{ moeda: c(12000) }], impacto: 0, severidade: 'positivo' });
  });
  it('mês passado sem lançamentos também é projetado pela média', () => {
    // Jan, fev e abr com dados; março vazio; hoje em maio → 3 × 1000 + 1000 × 9 = 12.000.
    const b = basePequena([
      ...['01', '02', '04'].flatMap((m): Itens => [[`2026-${m}-05`, 3000, 'Salário'], [`2026-${m}-10`, 2000, 'Aluguel']]),
    ]);
    expect(projecaoFimDoAno(ctx(b, '2026-05', '2026-05', '2026-05-10'))!.destaque).toEqual([{ moeda: c(12000) }]);
  });
  it('impacto = desvio da média mensal em relação ao ano anterior', () => {
    // 2025 (out–dez): poupança 500/mês. 2026: 1000/mês → +500 por mês.
    const b = basePequena([
      ...base.lancamentos.map((l) => [l.data, l.valorCentavos / 100, l.fluxo] as Itens[number]),
      ...mensal('2025-10', 3, 5, 2500, 'Salário'), ...mensal('2025-10', 3, 10, 2000, 'Aluguel'),
    ]);
    expect(projecaoFimDoAno(ctx(b, '2026-04', '2026-04', '2026-04-10'))!.impacto).toBe(c(500));
  });
  it('menos de 3 meses fechados no ano → nada', () => {
    expect(projecaoFimDoAno(ctx(base, '2026-03', '2026-03', '2026-03-10'))).toBeNull();
  });
});

describe('sazonalidade', () => {
  const gasto = (i: number) => (i % 12 === 7 ? 3000 : 1000); // agosto custa 3000
  it('agosto é o mês mais caro e está chegando → atenção', () => {
    // 30 meses (jan/25–jun/27): cada mês do calendário aparece ≥ 2 vezes.
    const base = basePequena(mensal('2025-01', 30, 10, gasto, 'Aluguel'));
    const r = sazonalidade(ctx(base, '2027-07', '2027-07', '2027-07-10'))!;
    expect(r.severidade).toBe('atencao');
    expect(textoSimples(r.texto)).toContain('agosto');
  });
  it('menos de 2 observações de cada mês (< 24 meses) → nada', () => {
    const base = basePequena(mensal('2025-01', 18, 10, gasto, 'Aluguel'));
    expect(sazonalidade(ctx(base, '2026-07', '2026-07', '2026-07-10'))).toBeNull();
  });
  it('gasto subindo sem sazonalidade → nada (compara com a média móvel)', () => {
    const base = basePequena(mensal('2025-01', 30, 10, (i) => 1000 + 10 * i, 'Aluguel'));
    expect(sazonalidade(ctx(base, '2027-07', '2027-07', '2027-07-10'))).toBeNull();
  });
});

describe('semCategoria', () => {
  it('soma e conta os lançamentos sem categoria do período', () => {
    const base = basePequena([['2026-04-05', 5000, 'Salário'], ['2026-04-10', 99, 'Pet shop'], ['2026-04-12', 50, 'Pet shop']]);
    const r = semCategoria(ctx(base, '2026-04', '2026-04', '2026-05-10'))!;
    expect(r).toMatchObject({ titulo: '2 lançamentos sem categoria', severidade: 'atencao', impacto: c(149), destaque: [{ moeda: c(149) }] });
    expect(r.filtro?.classificacoes).toEqual(['Sem categoria']);
  });
  it('nenhum sem categoria → nada', () => {
    expect(semCategoria(ctx(basePequena([['2026-04-05', 5000, 'Salário']]), '2026-04', '2026-04', '2026-05-10'))).toBeNull();
  });
});

describe('planilha falsa', () => {
  const base = baseFalsa();
  const hoje = '2026-12-16';
  const ordem = { alerta: 0, atencao: 1, positivo: 2, info: 3 };
  it.each<AtalhoPeriodo>(['ultimos-6', 'este-mes', 'mes-passado', 'este-ano', 'ultimos-12'])('%s: ao menos 8 insights, sem falhas', (atalho) => {
    const periodo = periodoDoAtalho(atalho, hoje);
    const r = gerarInsights({ base, periodo, comparacao: periodoDeComparacao(periodo, 'anterior'), hoje });
    expect(r.falhas).toEqual([]);
    expect(r.insights.length).toBeGreaterThanOrEqual(8);
    // Ids únicos e todos com texto.
    expect(new Set(r.insights.map((i) => i.id)).size).toBe(r.insights.length);
    expect(r.insights.every((i) => i.texto.length > 0)).toBe(true);
    // Gravidade nunca "sobe" ao longo da lista.
    const g = r.insights.map((i) => ordem[i.severidade]);
    expect(g).toEqual([...g].sort((a, b) => a - b));
  });

  it('o gasto anômalo de agosto (geladeira) aparece', () => {
    const periodo = periodoDeMeses('2026-08', '2026-08');
    const r = lancamentosAnomalos({ base, periodo, comparacao: null, hoje })!;
    expect(textoSimples(r.texto)).toContain('Geladeira');
  });

  it('sem falsos positivos: só os gastos anômalos plantados são apontados', () => {
    const plantados = ['Conserto do carro', 'Tratamento dentário', 'Geladeira nova', 'Compras de Natal'];
    const achados: string[] = [];
    for (let m = 1; m <= 24; m++) {
      const mes = `${2024 + Math.ceil(m / 12)}-${String(((m - 1) % 12) + 1).padStart(2, '0')}`;
      const r = lancamentosAnomalos({ base, periodo: periodoDeMeses(mes, mes), comparacao: null, hoje });
      if (!r) continue;
      expect(r.titulo).toBe('Gasto fora do padrão'); // um só por mês
      achados.push(textoSimples(r.texto));
    }
    expect(achados.length).toBe(plantados.length);
    for (const p of plantados) expect(achados.some((t) => t.includes(p))).toBe(true);
  });

  it('o lançamento sem categoria (Pet shop, dez/25) vira insight', () => {
    const periodo = periodoDeMeses('2025-12', '2025-12');
    expect(semCategoria({ base, periodo, comparacao: null, hoje })?.texto).toBeDefined();
  });
});
