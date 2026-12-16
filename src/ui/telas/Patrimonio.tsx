// Tela Patrimônio & Investimentos (aba Patrimônio da planilha):
// - período PRÓPRIO desta tela: por padrão toda a história (do primeiro saldo
//   até hoje); dá para ver um ano, os últimos 12 meses ou o período do topo;
// - cards: riqueza, crescimento no período, aportes, rendimento estimado,
//   meses de reserva;
// - linha da riqueza (meses "sem dado" ficam em branco, não viram zero);
// - onde o dinheiro está (por conta, dólar convertido pela cotação);
// - tabela mês a mês: variação, aportes e rendimento estimado;
// - botão para lançar/corrigir os saldos de um mês (toque num mês para corrigir).
import { useMemo, useState } from 'react';
import { mesDe } from '../../data/datas';
import {
  composicaoPatrimonio,
  evolucaoPatrimonio,
  gastoMedioMensal,
  mesesDeReserva,
  resumoPatrimonioNoPeriodo,
  seriePatrimonio,
} from '../../metrics/patrimonio';
import { mesesDoPeriodo, periodoDeMeses, rotuloMesCurto } from '../../metrics/periodo';
import { anosComPatrimonio, intervaloPatrimonio } from '../../metrics/selecao';
import { Botao, Cartao, Chip, Destaque, EstadoVazio, Moeda, TituloSecao } from '../componentes/base';
import { FormPatrimonio } from '../componentes/FormPatrimonio';
import { CartaoMetas } from '../componentes/Metas';
import { IconeEditar } from '../componentes/Icones';
import { CORES, Grafico, useCorDoGrafico, type OpcoesGrafico } from '../componentes/Grafico';
import { useApp } from '../estado/AppEstado';
import { moeda, moedaCompacta, percentual } from '../formato';

const NUM1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function TelaPatrimonio() {
  const corDoGrafico = useCorDoGrafico();
  const { base, periodo, prefs, alterarPrefs, hoje, abrirLancamentos } = useApp();
  const oc = prefs.ocultarValores;
  const escolha = prefs.periodoPatrimonio ?? 'tudo';
  const anos = useMemo(() => anosComPatrimonio(base!), [base]);
  const { mesInicio, mesFim } = useMemo(
    () => intervaloPatrimonio(escolha, base!, hoje, mesesDoPeriodo(periodo)),
    [escolha, base, hoje, periodo],
  );
  const periodoTela = periodoDeMeses(mesInicio, mesFim);
  const opcoesPeriodo: { valor: string; nome: string }[] = [
    { valor: 'tudo', nome: 'Desde o início' },
    ...anos.map((a) => ({ valor: a, nome: a })),
    { valor: 'ultimos-12', nome: 'Últimos 12 meses' },
    { valor: 'topo', nome: 'Período do topo' },
  ];
  // Mês aberto no formulário de saldos (null = fechado).
  const [mesEditando, setMesEditando] = useState<string | null>(null);
  const form = <FormPatrimonio aberto={mesEditando !== null} mesInicial={mesEditando ?? mesDe(hoje)} aoFechar={() => setMesEditando(null)} />;

  const resumo = useMemo(() => resumoPatrimonioNoPeriodo(base!, mesInicio, mesFim), [base, mesInicio, mesFim]);
  const composicao = useMemo(() => composicaoPatrimonio(base!, mesFim), [base, mesFim]);
  const reserva = useMemo(() => mesesDeReserva(base!, hoje), [base, hoje]);
  const gastoMedio = useMemo(() => gastoMedioMensal(base!, hoje), [base, hoje]);
  const evolucao = useMemo(
    () => evolucaoPatrimonio(base!).filter((e) => e.mes >= mesInicio && e.mes <= mesFim).reverse(),
    [base, mesInicio, mesFim],
  );

  // Linha da riqueza: todos os meses do período escolhido nesta tela.
  const serie = useMemo(
    () => seriePatrimonio(base!).filter((p) => p.mes >= mesInicio && p.mes <= mesFim),
    [base, mesInicio, mesFim],
  );

  const opcoesLinha: OpcoesGrafico = useMemo(() => ({
    grid: { left: 8, right: 12, top: 10, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => (v === null || v === undefined ? 'sem dado' : moeda(v, oc)) },
    xAxis: { type: 'category', data: serie.map((p) => rotuloMesCurto(p.mes)), boundaryGap: false, axisTick: { show: false }, axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value', scale: true, axisLabel: { formatter: (v: number) => moedaCompacta(v, oc) }, splitNumber: 3 },
    series: [{
      name: 'Riqueza', type: 'line', smooth: true, symbolSize: 8, connectNulls: false,
      data: serie.map((p) => p.riqueza),
      itemStyle: { color: CORES.investido }, areaStyle: { color: 'rgba(37,99,235,0.10)' },
    }],
  }), [serie, oc]);

  const opcoesContas: OpcoesGrafico = useMemo(() => ({
    color: CORES.serie,
    tooltip: { trigger: 'item', valueFormatter: (v: number) => moeda(v, oc) },
    series: [{
      type: 'pie', radius: ['45%', '75%'], label: { show: false },
      data: (composicao?.contas ?? []).filter((c) => c.valor > 0).map((c) => ({ name: c.nome, value: c.valor })),
    }],
  }), [composicao, oc]);

  if (base!.patrimonio.every((s) => s.riquezaCentavos === null)) {
    return (
      <>
        <EstadoVazio titulo="Sem dados de patrimônio" texto="Lance o saldo de cada conta no fim do mês para acompanhar sua riqueza."
          acao={<Botao aoTocar={() => setMesEditando(mesDe(hoje))}>Lançar saldos do mês</Botao>} />
        {form}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <Botao className="w-full" aoTocar={() => setMesEditando(mesDe(hoje))}>
        <IconeEditar width={18} height={18} /> Atualizar saldos de {rotuloMesCurto(mesDe(hoje))}
      </Botao>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Período desta tela">
        {opcoesPeriodo.map((o) => (
          <Chip key={o.valor} ativo={escolha === o.valor} aoTocar={() => alterarPrefs({ periodoPatrimonio: o.valor })}>{o.nome}</Chip>
        ))}
      </div>
      <p className="-mt-2 text-xs text-slate-500">Mostrando {rotuloMesCurto(mesInicio)} a {rotuloMesCurto(mesFim)}.</p>
      <div className="grid grid-cols-2 gap-3">
        <Cartao className="col-span-2" rotulo="Riqueza">
          <p className="text-sm text-slate-500">Riqueza {resumo && `em ${rotuloMesCurto(resumo.atual.mes)}`}</p>
          <Destaque>{resumo ? <Moeda centavos={resumo.atual.riqueza} /> : '—'}</Destaque>
          {resumo && resumo.inicio.mes !== resumo.atual.mes && (
            <p className={`numeros text-sm font-medium ${resumo.crescimento >= 0 ? 'text-receita' : 'text-gasto'}`}>
              {resumo.crescimento >= 0 ? '▲' : '▼'} {moeda(Math.abs(resumo.crescimento), oc)} desde {rotuloMesCurto(resumo.inicio.mes)}
              {resumo.crescimentoPct !== null && ` (${percentual(resumo.crescimentoPct)})`}
            </p>
          )}
        </Cartao>
        <Cartao aoTocar={() => abrirLancamentos({ periodo: periodoTela, classificacoes: ['Investimentos'] })} rotulo="Aportes: ver lançamentos">
          <p className="text-sm text-slate-500">Aportes</p>
          <p className="mt-1 text-lg font-semibold"><Moeda centavos={resumo?.aportes ?? 0} /></p>
          <p className="text-xs text-slate-500">lançados como Investimentos</p>
        </Cartao>
        <Cartao rotulo="Rendimento estimado">
          <p className="text-sm text-slate-500">Rendimento estimado</p>
          <p className="mt-1 text-lg font-semibold"><Moeda centavos={resumo?.rendimentoEstimado ?? 0} /></p>
          <p className="text-xs text-slate-500">{resumo?.rendimentoIncompleto ? 'variação − poupança; meses sem lançamentos ficam de fora' : 'variação − poupança'}</p>
        </Cartao>
        <Cartao className="col-span-2" rotulo="Reserva">
          <p className="text-sm text-slate-500">Seu patrimônio cobre</p>
          <p className="mt-1 text-lg font-semibold">{reserva === null ? '—' : `${NUM1.format(reserva)} meses de gastos`}</p>
          {gastoMedio !== null && <p className="text-xs text-slate-500">Gasto médio dos últimos 12 meses fechados: {moeda(gastoMedio, oc)}</p>}
        </Cartao>
      </div>
      <CartaoMetas />

      <Cartao rotulo="Evolução da riqueza">
        <TituloSecao>Evolução da riqueza</TituloSecao>
        <Grafico rotulo="Gráfico de linha da riqueza por mês" opcoes={opcoesLinha} altura={220}
          aoClicar={(e) => {
            const p = serie[e.dataIndex];
            if (p) abrirLancamentos({ periodo: periodoDeMeses(p.mes, p.mes), classificacoes: ['Investimentos'] });
          }} />
        <p className="mt-1 text-xs text-slate-500">Meses sem saldo preenchido aparecem em branco (sem dado), não como zero. Toque num ponto para ver os aportes do mês.</p>
      </Cartao>

      {composicao && composicao.contas.length > 0 && (
        <Cartao rotulo="Onde está o dinheiro">
          <TituloSecao>Onde está o dinheiro ({rotuloMesCurto(composicao.mes)})</TituloSecao>
          <Grafico rotulo="Gráfico de rosca do patrimônio por conta" opcoes={opcoesContas} altura={180} />
          <ul className="mt-2 space-y-1.5 text-sm">
            {composicao.contas.map((c, i) => (
              <li key={c.chave} className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: corDoGrafico(CORES.serie[i % CORES.serie.length]!) }} />
                <span className="flex-1">{c.nome}{c.moeda === 'USD' && <span className="text-xs text-slate-500"> (US$ convertido)</span>}</span>
                <span className="numeros text-xs text-slate-500">{percentual(c.participacao)}</span>
                <Moeda centavos={c.valor} className="w-28 text-right" />
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      {evolucao.length > 0 && (
        <Cartao className="p-0" rotulo="Mês a mês">
          <div className="px-4 pt-4"><TituloSecao>Mês a mês</TituloSecao><p className="-mt-1 mb-1 text-xs text-slate-500">Toque num mês para corrigir os saldos.</p></div>
          <ul className="divide-y divide-slate-100 text-sm">
            {evolucao.map((e) => (
              <li key={e.mes}>
                <button className="block w-full px-4 py-2.5 text-left active:bg-slate-50" onClick={() => setMesEditando(e.mes)} aria-label={`Corrigir saldos de ${rotuloMesCurto(e.mes)}`}>
                <div className="flex justify-between">
                  <span className="font-medium">{rotuloMesCurto(e.mes)}{e.meses > 1 && <span className="text-xs font-normal text-slate-500"> (desde {rotuloMesCurto(e.mesAnterior)})</span>}</span>
                  <Moeda centavos={e.variacao} className={`font-medium ${e.variacao >= 0 ? 'text-receita' : ''}`} />
                </div>
                <div className="mt-0.5 flex justify-between text-xs text-slate-500">
                  <span>Aportes {moeda(e.aportes, oc)}</span>
                  <span>Rendimento est. {e.rendimentoEstimado === null ? 'sem dado' : moeda(e.rendimentoEstimado, oc)}</span>
                </div>
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
      {mesDe(hoje) <= mesFim && !base!.patrimonio.some((s) => s.mes === mesDe(hoje) && s.riquezaCentavos !== null) && (
        <p className="text-xs text-slate-500">O mês atual só entra quando você lançar os saldos dele (botão no topo).</p>
      )}
      {form}
    </div>
  );
}
