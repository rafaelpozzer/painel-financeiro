// Tela Resumo: poupança em destaque, receita/gastos/investido em lista e os
// gráficos receita × gastos e saldo acumulado.
// Tocar num item ou numa barra abre a lista de lançamentos já filtrada.
// Os números vêm prontos de src/metrics/resumo.ts; aqui só a apresentação.
import { useMemo, type ReactNode } from 'react';
import { CHAVE_SEM_CATEGORIA } from '../../data/normalizar';
import { periodoDeMeses, rotuloMesCurto } from '../../metrics/periodo';
import { dadosResumo, type CardResumo, type ChaveCard } from '../../metrics/resumo';
import { Botao, Cartao, Destaque, EstadoVazio, Legenda, Moeda, SeloVariacao as Selo, TituloSecao } from '../componentes/base';
import { BotaoImportarExtrato } from '../componentes/ImportarExtrato';
import { AvisoRecorrentes } from '../componentes/Recorrentes';
import { CORES, Grafico, type OpcoesGrafico } from '../componentes/Grafico';
import { IconeAlerta, IconeCofre, IconeDireita, IconeDownload, IconeUpload } from '../componentes/Icones';
import { LembreteBackup } from '../componentes/Backup';
import { useApp } from '../estado/AppEstado';
import { moeda, moedaCompacta, percentual } from '../formato';
import { useTemaEscuro } from '../tema';

/** Ícone e cor de cada linha da lista. */
const ESTILO_LINHA: Partial<Record<ChaveCard, { icone: ReactNode; fundo: string }>> = {
  receita: { icone: <IconeDownload width={18} height={18} />, fundo: 'bg-receita/10 text-receita' },
  gastos: { icone: <IconeUpload width={18} height={18} />, fundo: 'bg-slate-100 text-slate-500' },
  investido: { icone: <IconeCofre width={18} height={18} />, fundo: 'bg-investido/10 text-investido' },
};

export function TelaResumo() {
  const { base, periodo, periodoComparacao, prefs, abrirLancamentos, irPara } = useApp();
  const r = useMemo(() => dadosResumo(base!, periodo, periodoComparacao), [base, periodo, periodoComparacao]);
  const oc = prefs.ocultarValores;
  const escuro = useTemaEscuro();

  const card = (chave: ChaveCard) => r.cards.find((c) => c.chave === chave)!;
  const abrirCard = (c: CardResumo) => abrirLancamentos(c.classificacoes.length ? { classificacoes: c.classificacoes } : {});

  // Eixos comuns aos dois gráficos (grade e cores vêm do <Grafico>).
  const eixos = useMemo(() => ({
    eixoX: { type: 'category', data: r.meses.map(rotuloMesCurto) },
    eixoY: { type: 'value', splitNumber: 3, axisLabel: { formatter: (v: number) => moedaCompacta(v, oc) } },
  }), [r, oc]);

  const opcoesBarras: OpcoesGrafico = useMemo(() => ({
    grid: { left: 4, right: 4, top: 8, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => moeda(v, oc) },
    xAxis: eixos.eixoX,
    yAxis: eixos.eixoY,
    series: [
      { name: 'Receita', type: 'bar', barGap: '20%', barMaxWidth: 16, data: r.barras.map((b) => b.receita), itemStyle: { color: CORES.receita, borderRadius: [4, 4, 0, 0] } },
      {
        name: 'Gastos', type: 'bar', barMaxWidth: 16,
        // Cinza; vermelho só no mês em que os gastos passaram da receita.
        data: r.barras.map((b) => ({ value: b.gastos, itemStyle: { color: b.gastos > b.receita ? CORES.gasto : CORES.anterior } })),
        itemStyle: { borderRadius: [4, 4, 0, 0] },
      },
    ],
  }), [r, oc, escuro, eixos]);
  const algumMesNoVermelho = r.barras.some((b) => b.gastos > b.receita);

  const ultimoSaldo = r.saldoAcumulado.at(-1)?.valor ?? 0;
  const opcoesSaldo: OpcoesGrafico = useMemo(() => ({
    grid: { left: 4, right: 12, top: 24, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => moeda(v, oc) },
    xAxis: { ...eixos.eixoX, boundaryGap: false },
    yAxis: eixos.eixoY,
    series: [{
      name: 'Saldo acumulado', type: 'line', smooth: true, symbol: 'circle', symbolSize: 0, showSymbol: true,
      data: r.saldoAcumulado.map((s, i) =>
        i === r.saldoAcumulado.length - 1
          ? {
              value: s.valor, symbolSize: 8,
              itemStyle: { color: CORES.marca },
              label: { show: !oc, position: 'top', align: 'right', offset: [4, 0], formatter: () => moedaCompacta(s.valor), color: escuro ? '#f1f5f9' : '#0f172a', fontWeight: 600, fontSize: 11 },
            }
          : s.valor,
      ),
      lineStyle: { width: 2.5, color: CORES.marca }, itemStyle: { color: CORES.marca }, areaStyle: { color: 'rgba(15,118,110,0.12)' },
    }],
  }), [r, oc, escuro, eixos]);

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

  const poupanca = card('poupanca');
  const taxa = card('taxaPoupanca');
  const larguraTaxa = Math.min(Math.max(taxa.valor ?? 0, 0), 1) * 100;

  return (
    <div className="space-y-3">
      <AvisoRecorrentes />
      <LembreteBackup />

      {/* 1. Destaque: poupança do período e taxa de poupança. */}
      <Cartao aoTocar={() => abrirCard(poupanca)} rotulo="Poupança: ver lançamentos" className="block w-full">
        <span className="flex items-center justify-between text-sm text-slate-500">
          Poupança no período <IconeDireita width={18} height={18} className="text-slate-400" />
        </span>
        <Destaque className="block"><Moeda centavos={poupanca.valor ?? 0} /></Destaque>
        <span className="mt-1.5 block min-h-5"><Selo v={poupanca.variacao} subirEhBom formato="moeda" /></span>
        <span className="mt-3 block border-t border-slate-200 pt-3">
          <span className="flex items-center justify-between gap-2 text-sm text-slate-500">
            Taxa de poupança
            <span className="flex items-center gap-1.5">
              <b className="numeros text-base text-slate-800">{percentual(taxa.valor)}</b>
              <Selo v={taxa.variacao} subirEhBom formato="percentual" compacto />
            </span>
          </span>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
            <span className="block h-full rounded-full bg-marca" style={{ width: `${larguraTaxa}%` }} />
          </span>
        </span>
      </Cartao>

      {/* 2. Receita, gastos e investido em lista. */}
      <Cartao className="px-4 py-1" rotulo="Receita, gastos e investido">
        <ul className="divide-y divide-slate-200">
          {(['receita', 'gastos', 'investido'] as const).map((chave) => {
            const c = card(chave);
            const estilo = ESTILO_LINHA[chave]!;
            return (
              <li key={chave}>
                <button type="button" onClick={() => abrirCard(c)} aria-label={`${c.titulo}: ver lançamentos`}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-3 text-left active:bg-slate-50">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${estilo.fundo}`}>{estilo.icone}</span>
                  <span className="flex-1 text-[15px]">{c.titulo}</span>
                  <span className="flex flex-col items-end gap-0.5">
                    <Moeda centavos={c.valor ?? 0} className="text-base font-semibold" />
                    <Selo v={c.variacao} subirEhBom={c.subirEhBom} formato="moeda" compacto />
                  </span>
                  <IconeDireita width={18} height={18} className="shrink-0 text-slate-400" />
                </button>
              </li>
            );
          })}
        </ul>
      </Cartao>

      {r.atual.semCategoria !== 0 && (
        <button type="button" onClick={() => abrirLancamentos({ categorias: [CHAVE_SEM_CATEGORIA] })}
          className="flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-left text-sm text-amber-800">
          <IconeAlerta width={18} height={18} className="shrink-0" />
          <span className="flex-1"><Moeda centavos={r.atual.semCategoria} /> sem categoria cadastrada (fora dos totais)</span>
          <b className="shrink-0">Ver</b>
        </button>
      )}

      {/* 3. Receita × gastos por mês. */}
      <Cartao rotulo="Receita e gastos por mês">
        <TituloSecao>Receita × gastos por mês</TituloSecao>
        <Legenda itens={[
          { cor: 'var(--color-receita)', nome: 'Receita' },
          { cor: 'var(--color-slate-400)', nome: 'Gastos' },
          ...(algumMesNoVermelho ? [{ cor: 'var(--color-gasto)', nome: 'Gastou mais que ganhou' }] : []),
        ]} />
        <Grafico rotulo="Gráfico de barras de receita e gastos por mês" opcoes={opcoesBarras} altura={210}
          aoClicar={(e) => {
            const mes = r.meses[e.dataIndex];
            if (!mes) return;
            abrirLancamentos({
              periodo: periodoDeMeses(mes, mes),
              classificacoes: e.seriesName === 'Receita' ? ['Receita'] : ['Despesa', 'Despesa Futura'],
            });
          }} />
        <p className="mt-1 text-xs text-slate-400">Toque numa barra para ver os lançamentos do mês.</p>
      </Cartao>

      {/* 4. Saldo acumulado. */}
      <Cartao rotulo="Saldo acumulado">
        <TituloSecao acao={<span className="text-xs text-slate-500">receita − gastos</span>}>Saldo acumulado</TituloSecao>
        <Grafico rotulo={`Gráfico de linha do saldo acumulado, terminando em ${moeda(ultimoSaldo, oc)}`} opcoes={opcoesSaldo} altura={170}
          aoClicar={(e) => {
            const mes = r.meses[e.dataIndex];
            if (mes) abrirLancamentos({ periodo: periodoDeMeses(mes, mes) });
          }} />
      </Cartao>
    </div>
  );
}
