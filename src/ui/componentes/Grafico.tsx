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

export function Grafico({ opcoes, altura = 220, aoClicar, rotulo }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const grafico = useRef<echarts.ECharts | null>(null);
  const clique = useRef(aoClicar);
  clique.current = aoClicar;

  useEffect(() => {
    const g = echarts.init(div.current!, undefined, { renderer: 'canvas' });
    grafico.current = g;
    g.on('click', (e) => clique.current?.(e as EventoGrafico));
    const obs = new ResizeObserver(() => g.resize());
    obs.observe(div.current!);
    return () => {
      obs.disconnect();
      g.dispose();
      grafico.current = null;
    };
  }, []);

  useEffect(() => {
    grafico.current?.setOption(
      { animationDuration: 300, textStyle: { fontFamily: 'system-ui, sans-serif' }, ...opcoes },
      true,
    );
  }, [opcoes]);

  return <div ref={div} style={{ height: altura }} className="w-full" role="img" aria-label={rotulo} />;
}
