// Tela Receitas: total, salário × renda extra, fontes e evolução mensal.
import { useMemo } from 'react';
import { variacao } from '../../metrics/comparacao';
import { categoriasDeReceita, receitasPorMes, resumoReceitas, tendenciaRendaExtra } from '../../metrics/receitas';
import { MESES_MINIMOS_GRAFICO } from '../../metrics/resumo';
import { mesesDoPeriodo, periodoDeMeses, rotuloMesCurto } from '../../metrics/periodo';
import { totaisDoPeriodo } from '../../metrics/totais';
import { somarMeses } from '../../data/datas';
import { Cartao, Destaque, EstadoVazio, Moeda, SeloVariacao, TituloSecao } from '../componentes/base';
import { CORES, Grafico, type OpcoesGrafico } from '../componentes/Grafico';
import { TituloComVoltar } from '../componentes/Voltar';
import { useApp } from '../estado/AppEstado';
import { moeda, moedaCompacta, percentual } from '../formato';

/** Tons de verde para as fontes de receita (o 1º é a cor de receita do app). */
const VERDES = [CORES.receita, '#6ee7b7', '#0d9488', '#a7f3d0', '#047857', '#99f6e4'];

export function TelaReceitas() {
  const { base, periodo, periodoComparacao, prefs, abrirLancamentos } = useApp();
  const oc = prefs.ocultarValores;

  const r = useMemo(() => resumoReceitas(base!, totaisDoPeriodo(base!, periodo)), [base, periodo]);
  const rc = useMemo(
    () => (periodoComparacao ? resumoReceitas(base!, totaisDoPeriodo(base!, periodoComparacao)) : null),
    [base, periodoComparacao],
  );

  // Gráfico: meses do período (no mínimo 6, para dar contexto).
  const meses = useMemo(() => {
    const m = mesesDoPeriodo(periodo);
    if (m.length >= MESES_MINIMOS_GRAFICO) return m;
    const fim = m[m.length - 1]!;
    return Array.from({ length: MESES_MINIMOS_GRAFICO }, (_, i) => somarMeses(fim, i - MESES_MINIMOS_GRAFICO + 1));
  }, [periodo]);
  const porMes = useMemo(() => receitasPorMes(base!, meses), [base, meses]);
  const tendencia = useMemo(() => tendenciaRendaExtra(base!, meses), [base, meses]);
  const fontes = categoriasDeReceita(base!);

  const opcoes: OpcoesGrafico = useMemo(() => ({
    grid: { left: 8, right: 8, top: 30, bottom: 4, containLabel: true },
    legend: { top: 0, itemWidth: 12, itemHeight: 12 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => moeda(v, oc) },
    xAxis: { type: 'category', data: meses.map(rotuloMesCurto), axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => moedaCompacta(v, oc) }, splitNumber: 3 },
    // Receita é verde: cada fonte num tom de verde (a maior, o salário, no tom do app).
    series: [...fontes].reverse().map((f) => ({
      name: f.nome, type: 'bar', stack: 'receita', chave: f.chave, barMaxWidth: 28,
      itemStyle: { color: VERDES[fontes.indexOf(f) % VERDES.length] },
      data: porMes.map((m) => m.porFonte[f.chave] ?? 0),
    })),
  }), [fontes, porMes, meses, oc]);

  if (r.total === 0) {
    return (<><TituloComVoltar titulo="Receitas" /><EstadoVazio titulo="Sem receitas neste período" texto="Escolha outro período no topo." /></>);
  }

  const v = (a: number, b?: number) => (b === undefined ? null : variacao(a, b));

  return (
    <div className="space-y-4">
      <TituloComVoltar titulo="Receitas" />

      <div className="grid grid-cols-2 gap-3">
        <Cartao className="col-span-2" aoTocar={() => abrirLancamentos({ classificacoes: ['Receita'] })} rotulo="Receita total: ver lançamentos">
          <p className="text-sm text-slate-500">Receita total</p>
          <Destaque><Moeda centavos={r.total} /></Destaque>
          <span className="mt-1.5 block"><SeloVariacao v={v(r.total, rc?.total)} subirEhBom /></span>
        </Cartao>
        <Cartao rotulo="Salário">
          <p className="text-sm text-slate-500">Salário</p>
          <p className="mt-1 text-lg font-semibold"><Moeda centavos={r.salario} /></p>
          <SeloVariacao v={v(r.salario, rc?.salario)} subirEhBom compacto />
        </Cartao>
        <Cartao rotulo="Renda extra">
          <p className="text-sm text-slate-500">Renda extra</p>
          <p className="mt-1 text-lg font-semibold"><Moeda centavos={r.extra} /></p>
          <p className="text-xs text-slate-500">{percentual(r.participacaoExtra)} da receita</p>
        </Cartao>
      </div>

      <Cartao rotulo="Receitas por mês">
        <TituloSecao>Receitas por mês</TituloSecao>
        <Grafico rotulo="Gráfico de barras empilhadas das receitas por fonte" opcoes={opcoes} altura={240}
          aoClicar={(e) => {
            const mes = meses[e.dataIndex];
            const fonte = fontes.find((f) => f.nome === e.seriesName);
            if (mes && fonte) abrirLancamentos({ periodo: periodoDeMeses(mes, mes), categorias: [fonte.chave] });
          }} />
        {tendencia !== null && (
          <p className="mt-2 text-sm text-slate-600">
            Renda extra {Math.abs(tendencia) < 1000 ? 'estável' : tendencia > 0 ? 'em alta' : 'em queda'} nestes {meses.length} meses
            {Math.abs(tendencia) >= 1000 && <> ({tendencia > 0 ? '+' : '−'}{moeda(Math.abs(tendencia), oc)} por mês, em média)</>}.
          </p>
        )}
      </Cartao>

      <Cartao className="p-0" rotulo="Fontes de receita">
        <div className="px-4 pt-4"><TituloSecao>Fontes no período</TituloSecao></div>
        <ul className="divide-y divide-slate-100">
          {r.porFonte.map((f) => (
            <li key={f.chave}>
              <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-slate-50"
                onClick={() => abrirLancamentos({ categorias: [f.chave] })}>
                <span>
                  <span className="block text-sm font-medium">{f.nome}</span>
                  <span className="text-xs text-slate-500">{percentual(f.participacao)} da receita</span>
                </span>
                <Moeda centavos={f.valor} className="text-[15px] font-semibold" />
              </button>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}
