// Tela "Para onde vai o dinheiro":
// - rosca por tipo de fluxo; tocar numa fatia mostra as categorias daquele tipo;
// - ranking das categorias com variação contra o período de comparação.
// Tocar numa categoria (na rosca ou no ranking) abre os lançamentos.
import { useMemo, useState } from 'react';
import type { Chave } from '../../data/tipos';
import { distribuicaoDoTipo, distribuicaoPorTipo, nomeDoTipo, rankingCategorias } from '../../metrics/categorias';
import { totaisDoPeriodo } from '../../metrics/totais';
import { Cartao, Chip, EstadoVazio, Moeda, SeloVariacao, TituloSecao } from '../componentes/base';
import { CORES, Grafico, useCorDoGrafico, type OpcoesGrafico } from '../componentes/Grafico';
import { TituloComVoltar } from '../componentes/Voltar';
import { useApp } from '../estado/AppEstado';
import { moeda, percentual } from '../formato';

export function TelaGastos() {
  const corDoGrafico = useCorDoGrafico();
  const { base, periodo, periodoComparacao, prefs, abrirLancamentos } = useApp();
  const oc = prefs.ocultarValores;
  const [tipo, setTipo] = useState<Chave | null>(null);
  const [todas, setTodas] = useState(false);

  const atual = useMemo(() => totaisDoPeriodo(base!, periodo), [base, periodo]);
  const comp = useMemo(() => (periodoComparacao ? totaisDoPeriodo(base!, periodoComparacao) : null), [base, periodoComparacao]);
  const fatias = useMemo(
    () => (tipo ? distribuicaoDoTipo(base!, atual, tipo) : distribuicaoPorTipo(base!, atual)),
    [base, atual, tipo],
  );
  const ranking = useMemo(() => {
    const r = rankingCategorias(base!, atual, comp);
    return tipo ? r.filter((i) => i.tipoChave === tipo) : r;
  }, [base, atual, comp, tipo]);

  const opcoes: OpcoesGrafico = useMemo(() => ({
    color: CORES.serie,
    tooltip: { trigger: 'item', valueFormatter: (v: number) => moeda(v, oc) },
    series: [{
      type: 'pie', radius: ['48%', '78%'], center: ['50%', '50%'], avoidLabelOverlap: true,
      label: { show: false },
      data: fatias.filter((f) => f.valor > 0).map((f) => ({ name: f.nome, value: f.valor, chave: f.chave })),
    }],
  }), [fatias, oc]);

  if (atual.gastos === 0 && ranking.length === 0) {
    return (<><TituloComVoltar titulo="Para onde vai o dinheiro" /><EstadoVazio titulo="Sem gastos neste período" texto="Escolha outro período no topo." /></>);
  }

  const totalMostrado = fatias.reduce((s, f) => s + f.valor, 0);
  const visiveis = todas ? ranking : ranking.slice(0, 10);

  return (
    <div className="space-y-4">
      <TituloComVoltar titulo="Para onde vai o dinheiro" />

      <Cartao rotulo="Gastos por tipo">
        <TituloSecao acao={tipo && <button className="text-sm font-medium text-marca" onClick={() => setTipo(null)}>← Todos os tipos</button>}>
          {tipo ? nomeDoTipo(base!, tipo) : 'Por tipo de fluxo'}
        </TituloSecao>
        <div className="relative">
          <Grafico rotulo="Gráfico de rosca dos gastos" opcoes={opcoes} altura={220}
            aoClicar={(e) => {
              const chave = (e.data as { chave: Chave }).chave;
              if (tipo) abrirLancamentos({ periodo, categorias: [chave] });
              else setTipo(chave);
            }} />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xs text-slate-500">Total</span>
            <Moeda centavos={totalMostrado} className="font-bold" />
          </div>
        </div>
        <ul className="mt-2 space-y-1">
          {fatias.map((f, i) => (
            <li key={f.chave}>
              <button className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left text-sm active:bg-slate-100"
                onClick={() => (tipo ? abrirLancamentos({ periodo, categorias: [f.chave] }) : setTipo(f.chave))}>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: corDoGrafico(CORES.serie[i % CORES.serie.length]!) }} />
                <span className="min-w-0 flex-1 truncate">{f.nome}</span>
                <span className="numeros text-xs text-slate-500">{percentual(f.participacao)}</span>
                <Moeda centavos={f.valor} className="w-28 text-right" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          {tipo ? 'Toque numa categoria para ver os lançamentos.' : 'Toque num tipo para ver as categorias.'}
          {' '}Gastos = despesas + longo prazo (investimentos ficam de fora).
        </p>
      </Cartao>

      <Cartao className="p-0" rotulo="Ranking de categorias">
        <div className="px-4 pt-4"><TituloSecao>Ranking de categorias</TituloSecao></div>
        <ol className="divide-y divide-slate-100">
          {visiveis.map((item, i) => (
            <li key={item.chave}>
              <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-slate-50"
                onClick={() => abrirLancamentos({ periodo, categorias: [item.chave] })}>
                <span className="numeros w-5 text-xs text-slate-400">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.nome}</span>
                  <span className="block text-xs text-slate-500">{nomeDoTipo(base!, item.tipoChave)} · {percentual(item.participacao)} dos gastos</span>
                </span>
                <span className="flex flex-col items-end">
                  <Moeda centavos={item.valor} className="text-[15px] font-semibold" />
                  <SeloVariacao v={item.variacao} subirEhBom={false} compacto />
                </span>
              </button>
            </li>
          ))}
        </ol>
        {ranking.length > 10 && (
          <div className="border-t border-slate-100 p-2 text-center">
            <Chip aoTocar={() => setTodas(!todas)}>{todas ? 'Mostrar só as 10 maiores' : `Ver todas (${ranking.length})`}</Chip>
          </div>
        )}
      </Cartao>
    </div>
  );
}
