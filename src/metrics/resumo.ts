// =============================================================================
// Dados prontos para a tela Resumo: cards com variação e séries dos gráficos.
// =============================================================================

import type { Classificacao } from '../data/tipos';
import { variacao, type Variacao } from './comparacao';
import { mesesDoPeriodo, type Periodo } from './periodo';
import { mesDe, somarMeses } from '../data/datas';
import { saldoAcumulado, totaisDoPeriodo, totaisPorMes, type Base, type Totais } from './totais';

export type ChaveCard = 'receita' | 'gastos' | 'investido' | 'poupanca' | 'taxaPoupanca';

export interface CardResumo {
  chave: ChaveCard;
  titulo: string;
  /** Centavos, ou fração (0–1) no card de taxa. */
  valor: number | null;
  formato: 'moeda' | 'percentual';
  variacao: Variacao | null;
  /** Se subir é bom (receita, poupança) ou ruim (gastos). */
  subirEhBom: boolean;
  /** Classificações que o card representa (para abrir a lista filtrada). */
  classificacoes: Classificacao[];
}

export interface DadosResumo {
  atual: Totais;
  comparacao: Totais | null;
  cards: CardResumo[];
  /** Meses do gráfico de barras (no mínimo 6, terminando no fim do período). */
  meses: string[];
  barras: { mes: string; receita: number; gastos: number }[];
  saldoAcumulado: { mes: string; valor: number }[];
}

/** Mínimo de meses nos gráficos, para dar contexto mesmo em "este mês". */
export const MESES_MINIMOS_GRAFICO = 6;

export function dadosResumo(base: Base, periodo: Periodo, comparacao: Periodo | null): DadosResumo {
  const atual = totaisDoPeriodo(base, periodo);
  const comp = comparacao ? totaisDoPeriodo(base, comparacao) : null;
  const v = (a: number, b: number | undefined) => (comp && b !== undefined ? variacao(a, b) : null);

  const cards: CardResumo[] = [
    { chave: 'receita', titulo: 'Receita', valor: atual.receita, formato: 'moeda', variacao: v(atual.receita, comp?.receita), subirEhBom: true, classificacoes: ['Receita'] },
    { chave: 'gastos', titulo: 'Gastos', valor: atual.gastos, formato: 'moeda', variacao: v(atual.gastos, comp?.gastos), subirEhBom: false, classificacoes: ['Despesa', 'Despesa Futura'] },
    { chave: 'investido', titulo: 'Investido', valor: atual.investido, formato: 'moeda', variacao: v(atual.investido, comp?.investido), subirEhBom: true, classificacoes: ['Investimentos'] },
    { chave: 'poupanca', titulo: 'Poupança', valor: atual.poupanca, formato: 'moeda', variacao: v(atual.poupanca, comp?.poupanca), subirEhBom: true, classificacoes: [] },
    {
      chave: 'taxaPoupanca',
      titulo: 'Taxa de poupança',
      valor: atual.taxaPoupanca,
      formato: 'percentual',
      // Para a taxa, a variação é em pontos percentuais (delta), sem %.
      variacao:
        comp && atual.taxaPoupanca !== null && comp.taxaPoupanca !== null
          ? { ...variacao(atual.taxaPoupanca, comp.taxaPoupanca), pct: null }
          : null,
      subirEhBom: true,
      classificacoes: [],
    },
  ];

  let meses = mesesDoPeriodo(periodo);
  if (meses.length < MESES_MINIMOS_GRAFICO) {
    const fim = mesDe(periodo.fim);
    meses = Array.from({ length: MESES_MINIMOS_GRAFICO }, (_, i) => somarMeses(fim, i - MESES_MINIMOS_GRAFICO + 1));
  }
  const porMes = totaisPorMes(base, meses);

  return {
    atual,
    comparacao: comp,
    cards,
    meses,
    barras: meses.map((m) => ({ mes: m, receita: porMes.get(m)!.receita, gastos: porMes.get(m)!.gastos })),
    saldoAcumulado: saldoAcumulado(base, meses),
  };
}
