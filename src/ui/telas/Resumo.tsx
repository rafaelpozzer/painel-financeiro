// Tela Resumo: cards (com variação) e gráficos receita × gastos e saldo acumulado.
// Tocar num card ou numa barra abre a lista de lançamentos já filtrada.
import { useMemo } from 'react';
import { CHAVE_SEM_CATEGORIA } from '../../data/normalizar';
import { periodoDeMeses, rotuloMesCurto } from '../../metrics/periodo';
import { dadosResumo, type CardResumo } from '../../metrics/resumo';
import { Botao, Cartao, EstadoVazio, Moeda, SeloVariacao, TituloSecao } from '../componentes/base';
import { BotaoImportarExtrato } from '../componentes/ImportarExtrato';
import { AvisoRecorrentes } from '../componentes/Recorrentes';
import { CORES, Grafico, type OpcoesGrafico } from '../componentes/Grafico';
import { IconeAlerta } from '../componentes/Icones';
import { LembreteBackup } from '../componentes/Backup';
import { useApp } from '../estado/AppEstado';
import { moeda, moedaCompacta, percentual } from '../formato';

export function TelaResumo() {
  const { base, periodo, periodoComparacao, prefs, abrirLancamentos, irPara } = useApp();
  const r = useMemo(() => dadosResumo(base!, periodo, periodoComparacao), [base, periodo, periodoComparacao]);
  const oc = prefs.ocultarValores;

  const abrirCard = (card: CardResumo) =>
    abrirLancamentos(card.classificacoes.length ? { classificacoes: card.classificacoes } : {});

  const opcoesBarras: OpcoesGrafico = useMemo(() => ({
    grid: { left: 8, right: 8, top: 30, bottom: 4, containLabel: true },
    legend: { top: 0, itemWidth: 12, itemHeight: 12 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => moeda(v, oc) },
    xAxis: { type: 'category', data: r.meses.map(rotuloMesCurto), axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => moedaCompacta(v, oc) }, splitNumber: 3 },
    series: [
      { name: 'Receita', type: 'bar', data: r.barras.map((b) => b.receita), itemStyle: { color: CORES.receita, borderRadius: [4, 4, 0, 0] } },
      { name: 'Gastos', type: 'bar', data: r.barras.map((b) => b.gastos), itemStyle: { color: CORES.gasto, borderRadius: [4, 4, 0, 0] } },
    ],
  }), [r, oc]);

  const opcoesSaldo: OpcoesGrafico = useMemo(() => ({
    grid: { left: 8, right: 8, top: 10, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => moeda(v, oc) },
    xAxis: { type: 'category', data: r.meses.map(rotuloMesCurto), boundaryGap: false, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => moedaCompacta(v, oc) }, splitNumber: 3 },
    series: [{
      name: 'Saldo acumulado', type: 'line', smooth: true, symbolSize: 8,
      data: r.saldoAcumulado.map((s) => s.valor),
      itemStyle: { color: CORES.marca }, areaStyle: { color: 'rgba(15,118,110,0.12)' },
    }],
  }), [r, oc]);

  // Começou do zero e ainda não lançou nada: mostra como começar.
  if (base!.lancamentos.length === 0) {
    return (
      <>
      <AvisoRecorrentes />
      <EstadoVazio
        titulo="Nenhum lançamento ainda"
        texto="Importe o extrato do banco (OFX, CSV ou PDF) para trazer tudo de uma vez, ou lance seus gastos e receitas à mão."
        acao={
          <div className="flex w-64 flex-col gap-2">
            <BotaoImportarExtrato variante="primario" className="w-full" />
            <Botao variante="secundario" className="w-full" aoTocar={() => irPara('entrada')}>Lançar à mão</Botao>
          </div>
        }
      />
      </>
    );
  }
  if (r.atual.quantidade === 0) {
    return <EstadoVazio titulo="Sem lançamentos neste período" texto="Escolha outro período no topo da tela." />;
  }

  return (
    <div className="space-y-4">
      <AvisoRecorrentes />
      <LembreteBackup />
      <div className="grid grid-cols-2 gap-3">
        {r.cards.map((card) => (
          <Cartao key={card.chave} aoTocar={() => abrirCard(card)} rotulo={`${card.titulo}: ver lançamentos`}
            className={card.chave === 'taxaPoupanca' ? 'col-span-2' : ''}>
            <p className="text-sm text-slate-500">{card.titulo}</p>
            <p className="mt-1 text-xl font-semibold">
              {card.formato === 'percentual'
                ? <span className="numeros">{percentual(card.valor)}</span>
                : <Moeda centavos={card.valor ?? 0} />}            </p>
            <SeloVariacao v={card.variacao} subirEhBom={card.subirEhBom} formato={card.formato} />
          </Cartao>
        ))}
      </div>

      {r.atual.semCategoria !== 0 && (
        <Cartao aoTocar={() => abrirLancamentos({ categorias: [CHAVE_SEM_CATEGORIA] })} className="w-full border border-amber-300 bg-amber-50">
          <p className="flex items-center gap-2 text-sm text-amber-800">
            <IconeAlerta width={18} height={18} />
            <span><Moeda centavos={r.atual.semCategoria} /> em lançamentos com Fluxo não cadastrado (fora dos totais). Toque para ver.</span>
          </p>
        </Cartao>
      )}

      <Cartao rotulo="Receita e gastos por mês">
        <TituloSecao>Receita × gastos por mês</TituloSecao>
        <Grafico rotulo="Gráfico de barras de receita e gastos por mês" opcoes={opcoesBarras} altura={240}
          aoClicar={(e) => {
            const mes = r.meses[e.dataIndex];
            if (!mes) return;
            abrirLancamentos({
              periodo: periodoDeMeses(mes, mes),
              classificacoes: e.seriesName === 'Receita' ? ['Receita'] : ['Despesa', 'Despesa Futura'],
            });
          }} />
        <p className="mt-1 text-xs text-slate-500">Toque numa barra para ver os lançamentos do mês.</p>
      </Cartao>

      <Cartao rotulo="Saldo acumulado">
        <TituloSecao>Saldo acumulado (receita − gastos)</TituloSecao>
        <Grafico rotulo="Gráfico de linha do saldo acumulado" opcoes={opcoesSaldo} altura={180}
          aoClicar={(e) => {
            const mes = r.meses[e.dataIndex];
            if (mes) abrirLancamentos({ periodo: periodoDeMeses(mes, mes) });
          }} />
      </Cartao>
    </div>
  );
}
