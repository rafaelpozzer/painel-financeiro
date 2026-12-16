// =============================================================================
// Mês parcial: o mês de HOJE ainda não terminou.
//
// Várias análises comparam um mês com outros. Se o mês ainda está na metade,
// comparar "1 a 16 de dezembro" com "novembro inteiro" engana: falta metade
// dos gastos (e às vezes da receita). Estas funções dizem se o período termina
// num mês incompleto e em que dia ele foi cortado, para as regras decidirem
// o que fazer (comparar os mesmos dias, ou deixar o mês de fora).
//
// Funciona também com seleções de meses não seguidos (Periodo.meses): o
// "último mês" é sempre o último mês da seleção (mesesDoPeriodo).
// =============================================================================

import { diasNoMes, mesDe } from '../data/datas';
import { mesesDoPeriodo, type Periodo } from './periodo';

/** Último dia do mês "AAAA-MM", como data ISO. */
export function ultimoDiaDoMes(mes: string): string {
  return `${mes}-${String(diasNoMes(mes)).padStart(2, '0')}`;
}

/** true se o mês "AAAA-MM" ainda não terminou na data `hoje`. */
export function mesIncompleto(mes: string, hoje: string): boolean {
  return ultimoDiaDoMes(mes) > hoje;
}

/** Último mês ("AAAA-MM") do período (respeita seleções não seguidas). */
export function ultimoMesDoPeriodo(p: Periodo): string {
  return mesesDoPeriodo(p).at(-1) ?? mesDe(p.fim);
}

/**
 * true se o período termina num mês que ainda não acabou (em relação a
 * `hoje`). Ex.: período 01/12 a 16/12 com hoje = 16/12 → true.
 * Um período de meses passados (mesmo que corte no meio do mês) → false.
 */
export function terminaEmMesIncompleto(p: Periodo, hoje: string): boolean {
  return mesIncompleto(ultimoMesDoPeriodo(p), hoje);
}

/** true se o período é SÓ o mês em andamento (ex.: atalho "Este mês"). */
export function soMesIncompleto(p: Periodo, hoje: string): boolean {
  const meses = mesesDoPeriodo(p);
  return meses.length === 1 && mesIncompleto(meses[0]!, hoje);
}

/** Meses do período que já terminaram (o mês em andamento fica de fora). */
export function mesesCompletosDoPeriodo(p: Periodo, hoje: string): string[] {
  return mesesDoPeriodo(p).filter((m) => !mesIncompleto(m, hoje));
}

/**
 * Dia de corte do mês em andamento: até que dia do mês já temos dados
 * (o menor entre o fim do período e hoje). Ex.: hoje 16/12 → 16.
 */
export function diaDeCorte(p: Periodo, hoje: string): number {
  const fim = p.fim < hoje ? p.fim : hoje;
  return Number(fim.slice(8, 10));
}
