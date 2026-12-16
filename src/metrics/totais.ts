// =============================================================================
// Totais: a base de quase todas as telas.
//
// Regras (iguais às da aba "Mensal" da planilha):
// - Receita       = Σ lançamentos com classificação Receita
//                   (hoje: Salário + Outros (Renda)).
// - Gastos        = Σ classificação Despesa + Despesa Futura
//                   (Necessidades básicas + Lazer + Educação + Longo Prazo).
//                   Investimentos NÃO entram nos gastos.
// - Investido     = Σ classificação Investimentos (aportes; negativo = resgate).
// - Poupança      = Receita − Gastos.
// - Reserva (est.)= 6 × Gastos.
// Valores negativos (estornos/ajustes) reduzem o total da própria categoria.
// Lançamentos "Sem categoria" ficam FORA de receita/gastos (a planilha também
// não os soma) e aparecem à parte, em `semCategoria`, para você corrigir.
// =============================================================================

import { CHAVE_SEM_CATEGORIA } from '../data/normalizar';
import type { Categoria, Chave, ContaPatrimonio, Lancamento, Orcamento, SnapshotPatrimonio } from '../data/tipos';
import { razao } from './comparacao';
import { dentroDoPeriodo, type Periodo } from './periodo';

/** Os dados importados que as métricas usam. */
export interface Base {
  lancamentos: Lancamento[];
  categorias: Categoria[];
  contas: ContaPatrimonio[];
  patrimonio: SnapshotPatrimonio[];
  orcamento: Orcamento | null;
}

/**
 * Papéis de alguns tipos de fluxo nas regras da aba Mensal. São os nomes de
 * TIPO usados na planilha (não de categorias), comparados sem maiúsculas.
 */
export const TIPOS = {
  essenciais: 'necessidades básicas',
  naoEssenciais: 'lazer',
  educacao: 'educação',
  longoPrazo: 'longo prazo',
  investimentos: 'investimentos',
  receitas: 'receitas',
} as const;

export interface Totais {
  receita: number;
  gastos: number;
  investido: number;
  poupanca: number;
  /** Poupança ÷ Receita (null sem receita). */
  taxaPoupanca: number | null;
  /** Poupança − Investido: o que sobrou e não foi lançado como investimento. */
  sobraNaoInvestida: number;
  /** Σ dos lançamentos sem categoria (fora dos totais acima). */
  semCategoria: number;
  porTipo: Record<Chave, number>;
  /** Chave da categoria → total. Sem categoria usa CHAVE_SEM_CATEGORIA. */
  porCategoria: Record<Chave, number>;
  quantidade: number;
}

export function totaisVazios(): Totais {
  return {
    receita: 0, gastos: 0, investido: 0, poupanca: 0, taxaPoupanca: null,
    sobraNaoInvestida: 0, semCategoria: 0, porTipo: {}, porCategoria: {}, quantidade: 0,
  };
}

/** Soma uma lista de lançamentos (já filtrada). */
export function totaisDe(lancamentos: readonly Lancamento[]): Totais {
  const t = totaisVazios();
  for (const l of lancamentos) {
    const v = l.valorCentavos;
    t.quantidade++;
    t.porTipo[l.tipoChave] = (t.porTipo[l.tipoChave] ?? 0) + v;
    const cat = l.categoriaChave ?? CHAVE_SEM_CATEGORIA;
    t.porCategoria[cat] = (t.porCategoria[cat] ?? 0) + v;
    switch (l.classificacao) {
      case 'Receita': t.receita += v; break;
      case 'Despesa':
      case 'Despesa Futura': t.gastos += v; break;
      case 'Investimentos': t.investido += v; break;
      case 'Sem categoria': t.semCategoria += v; break;
    }
  }
  t.poupanca = t.receita - t.gastos;
  t.taxaPoupanca = razao(t.poupanca, t.receita);
  t.sobraNaoInvestida = t.poupanca - t.investido;
  return t;
}

export function lancamentosDoPeriodo(base: Base, p: Periodo): Lancamento[] {
  return base.lancamentos.filter((l) => dentroDoPeriodo(l.data, p));
}

export function totaisDoPeriodo(base: Base, p: Periodo): Totais {
  return totaisDe(lancamentosDoPeriodo(base, p));
}

/** Agrupa os lançamentos por mês ("AAAA-MM" → lista). */
export function lancamentosPorMes(lancamentos: readonly Lancamento[]): Map<string, Lancamento[]> {
  const mapa = new Map<string, Lancamento[]>();
  for (const l of lancamentos) {
    const lista = mapa.get(l.mes);
    if (lista) lista.push(l);
    else mapa.set(l.mes, [l]);
  }
  return mapa;
}

/** Totais de cada mês pedido (meses sem lançamento = totais zerados). */
export function totaisPorMes(base: Base, meses: readonly string[], p?: Periodo): Map<string, Totais> {
  const fonte = p ? lancamentosDoPeriodo(base, p) : base.lancamentos;
  const porMes = lancamentosPorMes(fonte);
  return new Map(meses.map((m) => [m, totaisDe(porMes.get(m) ?? [])]));
}

/** Meses ("AAAA-MM") que têm pelo menos um lançamento, em ordem. */
export function mesesComDados(base: Base): string[] {
  return [...new Set(base.lancamentos.map((l) => l.mes))].sort();
}

// -----------------------------------------------------------------------------
// Visão "Mensal" (mesmas linhas da aba Mensal da planilha)
// -----------------------------------------------------------------------------

export interface LinhaMensal {
  mes: string;
  receitaTotal: number;
  necessidadesBasicas: number;
  /** % de Necessidades básicas sobre a receita ("Despesas Essenciais/Receita"). */
  essenciaisSobreReceita: number | null;
  naoEssenciais: number;
  naoEssenciaisSobreReceita: number | null;
  educacao: number;
  longoPrazo: number;
  investimentos: number;
  totalGastos: number;
  poupanca: number;
  reservaEmergenciaEstimada: number;
  /** Totais completos do mês (por tipo e categoria), para o detalhe. */
  totais: Totais;
}

export function linhaMensal(mes: string, t: Totais): LinhaMensal {
  const tipo = (k: string) => t.porTipo[k] ?? 0;
  return {
    mes,
    receitaTotal: t.receita,
    necessidadesBasicas: tipo(TIPOS.essenciais),
    essenciaisSobreReceita: razao(tipo(TIPOS.essenciais), t.receita),
    naoEssenciais: tipo(TIPOS.naoEssenciais),
    naoEssenciaisSobreReceita: razao(tipo(TIPOS.naoEssenciais), t.receita),
    educacao: tipo(TIPOS.educacao),
    longoPrazo: tipo(TIPOS.longoPrazo),
    investimentos: t.investido,
    totalGastos: t.gastos,
    poupanca: t.poupanca,
    reservaEmergenciaEstimada: 6 * t.gastos,
    totais: t,
  };
}

/** A visão Mensal para uma lista de meses (ex.: os 12 últimos). */
export function visaoMensal(base: Base, meses: readonly string[]): LinhaMensal[] {
  const porMes = totaisPorMes(base, meses);
  return meses.map((m) => linhaMensal(m, porMes.get(m)!));
}

// -----------------------------------------------------------------------------
// Séries
// -----------------------------------------------------------------------------

/** Ponto de uma série mensal. */
export interface PontoMensal {
  mes: string;
  valor: number;
}

/** Saldo acumulado: soma corrida da poupança mês a mês. */
export function saldoAcumulado(base: Base, meses: readonly string[]): PontoMensal[] {
  // Começa a somar desde o primeiro mês com dados, mesmo que antes da lista.
  const todos = mesesComDados(base);
  const ultimo = meses[meses.length - 1];
  if (!ultimo) return [];
  const anteriores = todos.filter((m) => m < meses[0]!);
  const porMes = totaisPorMes(base, [...anteriores, ...meses]);
  let acumulado = 0;
  for (const m of anteriores) acumulado += porMes.get(m)!.poupanca;
  return meses.map((m) => {
    acumulado += porMes.get(m)!.poupanca;
    return { mes: m, valor: acumulado };
  });
}
