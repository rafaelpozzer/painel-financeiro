// Tela Mensal: a mesma estrutura da aba Mensal da planilha.
// - Celular: um mês por vez (setas para trocar), sem rolagem horizontal.
// - Tela larga: tabela com todos os meses do período, como na planilha.
// Abaixo, o gráfico de linhas "ano × ano" para a métrica/categoria escolhida.
import { useMemo, useState } from 'react';
import { anoVsAno, NOMES_METRICAS, type Seletor } from '../../metrics/anoVsAno';
import { mesesDoPeriodo, periodoDeMeses, rotuloMesCurto, rotuloMesLongo } from '../../metrics/periodo';
import { tabelaMensal, type LinhaTabela } from '../../metrics/tabelaMensal';
import type { FiltroLancamentos } from '../../metrics/filtros';
import type { Classificacao } from '../../data/tipos';
import { Cartao, TituloSecao } from '../componentes/base';
import { CORES, Grafico, type OpcoesGrafico } from '../componentes/Grafico';
import { IconeDireita, IconeEsquerda } from '../componentes/Icones';
import { useApp } from '../estado/AppEstado';
import { moeda, moedaCompacta, percentual } from '../formato';

const MESES_ANO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Filtro de lançamentos para o toque numa linha da tabela. */
function filtroDaLinha(l: LinhaTabela, mes: string): FiltroLancamentos | null {
  const periodo = periodoDeMeses(mes, mes);
  switch (l.filtro.tipo) {
    case 'categoria': return { periodo, categorias: l.filtro.chaves };
    case 'tipo': return { periodo, tipos: l.filtro.chaves };
    case 'classificacao': return { periodo, classificacoes: l.filtro.chaves as Classificacao[] };
    default: return null;
  }
}

export function TelaMensal() {
  const { base, periodo, prefs, abrirLancamentos } = useApp();
  const oc = prefs.ocultarValores;
  const meses = useMemo(() => mesesDoPeriodo(periodo), [periodo]);
  const tabela = useMemo(() => tabelaMensal(base!, meses), [base, meses]);
  const [indice, setIndice] = useState(meses.length - 1);
  // Período mudou (no topo) → volta para o último mês do novo período.
  const chavePeriodo = meses.join();
  const [chaveVista, setChaveVista] = useState(chavePeriodo);
  if (chaveVista !== chavePeriodo) {
    setChaveVista(chavePeriodo);
    setIndice(meses.length - 1);
  }
  const [ocultarZeradas, setOcultarZeradas] = useState(true);
  const i = Math.min(indice, meses.length - 1);
  const mes = meses[i]!;

  const valorTexto = (l: LinhaTabela, v: number | null) => (l.formato === 'percentual' ? percentual(v) : v === null ? '—' : moeda(v, oc));
  const visivel = (l: LinhaTabela) => !ocultarZeradas || l.destaque !== 'normal' || l.valores.some((v) => v !== 0);
  const estiloLinha = (l: LinhaTabela) =>
    l.destaque === 'total' ? 'font-semibold bg-slate-50' : l.destaque === 'indicador' ? 'text-xs text-slate-500 italic' : '';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="h-5 w-5 accent-teal-700" checked={ocultarZeradas} onChange={(e) => setOcultarZeradas(e.target.checked)} />
          Ocultar linhas zeradas
        </label>
      </div>

      {/* Celular: um mês por vez */}
      <div className="md:hidden">
        <div className="mb-3 flex items-center justify-between rounded-2xl bg-white p-1 shadow-sm">
          <button className="rounded-xl p-3 disabled:opacity-30" disabled={i === 0} onClick={() => setIndice(i - 1)} aria-label="Mês anterior"><IconeEsquerda /></button>
          <span className="inline-block font-semibold first-letter:uppercase">{rotuloMesLongo(mes)}</span>
          <button className="rounded-xl p-3 disabled:opacity-30" disabled={i === meses.length - 1} onClick={() => setIndice(i + 1)} aria-label="Próximo mês"><IconeDireita /></button>
        </div>
        <div className="space-y-3">
          {tabela.secoes.map((s) => {
            const linhas = s.linhas.filter(visivel);
            if (!linhas.length) return null;
            return (
              <Cartao key={s.titulo} className="p-0" rotulo={s.titulo}>
                <h3 className="px-4 pt-3 text-sm font-semibold uppercase tracking-wide text-marca">{s.titulo}</h3>
                <ul className="mt-1 divide-y divide-slate-100">
                  {linhas.map((l) => {
                    const f = filtroDaLinha(l, mes);
                    return (
                      <li key={l.nome}>
                        <button className={`flex w-full justify-between gap-3 px-4 py-2.5 text-left text-sm ${estiloLinha(l)} ${f ? 'active:bg-slate-100' : ''}`}
                          disabled={!f} onClick={() => f && abrirLancamentos(f)}>
                          <span className="min-w-0">{l.nome}</span>
                          <span className={`numeros shrink-0 ${(l.valores[i] ?? 0) < 0 ? 'text-gasto' : ''}`}>{valorTexto(l, l.valores[i] ?? null)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Cartao>
            );
          })}
        </div>
      </div>

      {/* Tela larga: tabela completa, igual à planilha */}
      <Cartao className="hidden overflow-x-auto p-0 md:block" rotulo="Tabela mensal">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
              <th className="sticky left-0 bg-white px-3 py-2 text-left">Fluxo</th>
              {meses.map((m) => <th key={m} className="px-2 py-2 font-medium">{rotuloMesCurto(m)}</th>)}
            </tr>
          </thead>
          <tbody>
            {tabela.secoes.map((s) => (
              <SecaoTabela key={s.titulo} titulo={s.titulo} colunas={meses.length}>
                {s.linhas.filter(visivel).map((l) => (
                  <tr key={l.nome} className={`border-b border-slate-100 ${estiloLinha(l)}`}>
                    <td className="sticky left-0 bg-inherit px-3 py-1.5 whitespace-nowrap">{l.nome}</td>
                    {l.valores.map((v, k) => {
                      const f = filtroDaLinha(l, meses[k]!);
                      return (
                        <td key={k} className={`numeros px-2 py-1.5 text-right whitespace-nowrap ${(v ?? 0) < 0 ? 'text-gasto' : ''} ${f ? 'cursor-pointer hover:bg-teal-50' : ''}`}
                          onClick={() => f && abrirLancamentos(f)}>
                          {v === 0 && l.formato === 'moeda' ? <span className="text-slate-300">–</span> : valorTexto(l, v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </SecaoTabela>
            ))}
          </tbody>
        </table>
      </Cartao>

      <GraficoAnoVsAno />
    </div>
  );
}

function SecaoTabela({ titulo, colunas, children }: { titulo: string; colunas: number; children: React.ReactNode }) {
  return (
    <>
      <tr><td colSpan={colunas + 1} className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-marca">{titulo}</td></tr>
      {children}
    </>
  );
}

/** Linhas jan–dez do ano atual × ano anterior. */
function GraficoAnoVsAno() {
  const { base, periodo, prefs, abrirLancamentos } = useApp();
  const oc = prefs.ocultarValores;
  const ano = Number(periodo.fim.slice(0, 4));
  const [escolha, setEscolha] = useState('metrica:gastos');

  // Opções do seletor: métricas, tipos de fluxo e categorias (da TabDespesas).
  const opcoes = useMemo(() => {
    const tipos = [...new Map(base!.categorias.map((c) => [c.tipoChave, c.tipoNome])).entries()];
    return {
      metricas: Object.entries(NOMES_METRICAS).map(([k, n]) => ({ valor: `metrica:${k}`, nome: n })),
      tipos: tipos.map(([k, n]) => ({ valor: `tipo:${k}`, nome: n })),
      categorias: base!.categorias.map((c) => ({ valor: `categoria:${c.chave}`, nome: c.nome })),
    };
  }, [base]);

  const [tipo, chave] = escolha.split(/:(.*)/s) as [Seletor['tipo'], string];
  const seletor = { tipo, chave } as Seletor;
  const series = useMemo(() => anoVsAno(base!, ano, seletor), [base, ano, escolha]);

  const grafico: OpcoesGrafico = useMemo(() => ({
    grid: { left: 8, right: 12, top: 30, bottom: 4, containLabel: true },
    legend: { top: 0 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number | null) => (v === null ? 'sem dado' : moeda(v, oc)) },
    xAxis: { type: 'category', data: MESES_ANO, boundaryGap: false, axisTick: { show: false } },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => moedaCompacta(v, oc) }, splitNumber: 3 },
    series: [
      { name: String(ano - 1), type: 'line', data: series.anterior.valores, itemStyle: { color: CORES.anterior }, lineStyle: { type: 'dashed' }, symbolSize: 7 },
      { name: String(ano), type: 'line', data: series.atual.valores, itemStyle: { color: CORES.marca }, lineStyle: { width: 3 }, symbolSize: 9 },
    ],
  }), [series, ano, oc]);

  return (
    <Cartao rotulo="Ano contra ano">
      <TituloSecao>{ano} × {ano - 1}</TituloSecao>
      <select aria-label="O que comparar" className="mb-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3" value={escolha} onChange={(e) => setEscolha(e.target.value)}>
        <optgroup label="Totais">{opcoes.metricas.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}</optgroup>
        <optgroup label="Tipos de fluxo">{opcoes.tipos.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}</optgroup>
        <optgroup label="Categorias">{opcoes.categorias.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}</optgroup>
      </select>
      <Grafico rotulo={`Gráfico de linhas comparando ${ano} e ${ano - 1}`} opcoes={grafico} altura={240}
        aoClicar={(e) => {
          const a = Number(e.seriesName);
          const mes = `${a}-${String(e.dataIndex + 1).padStart(2, '0')}`;
          const p = periodoDeMeses(mes, mes);
          const f: FiltroLancamentos =
            seletor.tipo === 'categoria' ? { periodo: p, categorias: [seletor.chave] }
            : seletor.tipo === 'tipo' ? { periodo: p, tipos: [seletor.chave] }
            : seletor.chave === 'receita' ? { periodo: p, classificacoes: ['Receita'] }
            : seletor.chave === 'gastos' ? { periodo: p, classificacoes: ['Despesa', 'Despesa Futura'] }
            : seletor.chave === 'investido' ? { periodo: p, classificacoes: ['Investimentos'] }
            : { periodo: p };
          abrirLancamentos(f);
        }} />
      <p className="mt-1 text-xs text-slate-500">Linha tracejada = {ano - 1}. Meses sem dados ficam em branco. Toque num ponto para ver os lançamentos.</p>
    </Cartao>
  );
}
