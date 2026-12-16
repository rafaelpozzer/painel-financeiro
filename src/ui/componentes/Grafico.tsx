// =============================================================================
// Gráfico Apache ECharts. Importa só os módulos usados (o app fica leve) e
// repassa o toque/clique num elemento para `aoClicar` (drill-down).
// =============================================================================

import type { ECElementEvent } from 'echarts';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { useTemaEscuro } from '../tema';

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

export type OpcoesGrafico = echarts.EChartsCoreOption;
export type EventoGrafico = ECElementEvent;

/** Cores fixas dos gráficos (iguais às do Tailwind em index.css). */
export const CORES = {
  receita: '#059669',
  gasto: '#dc2626',
  investido: '#2563eb',
  marca: '#0f766e',
  anterior: '#94a3b8',
  serie: ['#0f766e', '#2563eb', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d', '#dc2626', '#475569'],
};

interface Props {
  opcoes: OpcoesGrafico;
  altura?: number;
  aoClicar?: (e: EventoGrafico) => void;
  rotulo: string;
}

/** Cor do cartão (fundo atrás do gráfico): borda entre as fatias da rosca. */
const COR_CARTAO = { claro: '#ffffff', escuro: '#1b2436' };

/**
 * No modo escuro as cores fixas acima ficam escuras demais sobre o cartão;
 * cada uma é trocada pela versão clara da mesma cor (igual ao index.css).
 */
const NO_ESCURO: Record<string, string> = {
  '#059669': '#34d399', '#dc2626': '#f87171', '#2563eb': '#60a5fa', '#0f766e': '#2dd4bf',
  '#94a3b8': '#64748b', '#d97706': '#fbbf24', '#7c3aed': '#a78bfa', '#db2777': '#f472b6',
  '#0891b2': '#22d3ee', '#65a30d': '#a3e635', '#475569': '#94a3b8',
  'rgba(15,118,110,0.12)': 'rgba(45,212,191,0.14)',
};

/** A cor como aparece no gráfico, no tema atual (para legendas feitas em HTML). */
export function useCorDoGrafico(): (cor: string) => string {
  const escuro = useTemaEscuro();
  return (cor) => (escuro ? NO_ESCURO[cor.toLowerCase()] ?? cor : cor);
}

/** Troca as cores pelas do modo escuro em qualquer lugar das opções. */
function corrigirCores(valor: unknown): unknown {
  if (typeof valor === 'string') return NO_ESCURO[valor.toLowerCase()] ?? valor;
  if (Array.isArray(valor)) return valor.map(corrigirCores);
  if (valor && typeof valor === 'object' && Object.getPrototypeOf(valor) === Object.prototype) {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, corrigirCores(v)]));
  }
  return valor; // números, funções etc.
}

/** Linhas de grade tracejadas e suaves, rótulos pequenos, sem "tracinhos" no eixo. */
function eixoPadrao(eixo: unknown, escuro: boolean): unknown {
  if (Array.isArray(eixo)) return eixo.map((e) => eixoPadrao(e, escuro));
  if (!eixo || typeof eixo !== 'object') return eixo;
  const e = eixo as Record<string, object | undefined>;
  const grade = escuro ? '#334155' : '#e2e8f0';
  return {
    ...e,
    axisTick: { show: false, ...e.axisTick },
    axisLine: { lineStyle: { color: grade }, ...e.axisLine },
    axisLabel: { color: escuro ? '#94a3b8' : '#64748b', fontSize: 11, ...e.axisLabel },
    splitLine: { lineStyle: { color: grade, type: 'dashed' }, ...e.splitLine },
  };
}

/** Ajustes que dependem do tema: fundo transparente, cores, eixos e borda das fatias. */
function comTema(opcoesOriginais: OpcoesGrafico, escuro: boolean): OpcoesGrafico {
  const opcoes = (escuro ? corrigirCores(opcoesOriginais) : opcoesOriginais) as OpcoesGrafico;
  const series = Array.isArray(opcoes.series) ? opcoes.series : opcoes.series ? [opcoes.series] : [];
  return {
    animationDuration: 300,
    textStyle: { fontFamily: 'system-ui, sans-serif' },
    ...opcoes,
    ...(opcoes.xAxis ? { xAxis: eixoPadrao(opcoes.xAxis, escuro) } : {}),
    ...(opcoes.yAxis ? { yAxis: eixoPadrao(opcoes.yAxis, escuro) } : {}),
    ...(opcoes.legend ? { legend: { textStyle: { color: escuro ? '#94a3b8' : '#64748b' }, ...(opcoes.legend as object) } } : {}),
    backgroundColor: 'transparent',
    series: series.map((s) =>
      (s as { type?: string }).type === 'pie'
        ? { ...s, itemStyle: { ...(s as { itemStyle?: object }).itemStyle, borderColor: escuro ? COR_CARTAO.escuro : COR_CARTAO.claro, borderWidth: 2 } }
        : s,
    ),
  };
}

export function Grafico({ opcoes, altura = 220, aoClicar, rotulo }: Props) {
  const escuro = useTemaEscuro();
  const div = useRef<HTMLDivElement>(null);
  const ultimas = useRef(opcoes);
  ultimas.current = opcoes;
  const grafico = useRef<echarts.ECharts | null>(null);
  const clique = useRef(aoClicar);
  clique.current = aoClicar;

  useEffect(() => {
    // O ECharts já traz o tema "dark" (eixos e textos claros).
    const g = echarts.init(div.current!, escuro ? 'dark' : undefined, { renderer: 'canvas' });
    grafico.current = g;
    g.setOption(comTema(ultimas.current, escuro), true);
    g.on('click', (e) => clique.current?.(e as EventoGrafico));
    const obs = new ResizeObserver(() => g.resize());
    obs.observe(div.current!);
    return () => {
      obs.disconnect();
      g.dispose();
      grafico.current = null;
    };
  }, [escuro]); // trocar o tema recria o gráfico

  useEffect(() => {
    grafico.current?.setOption(comTema(opcoes, escuro), true);
  }, [opcoes, escuro]);

  return <div ref={div} style={{ height: altura }} className="w-full" role="img" aria-label={rotulo} />;
}
