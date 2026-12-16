// =============================================================================
// Metas de objetivo: quanto já foi juntado nas contas escolhidas.
//
// - Saldo = soma das contas da meta no último mês com patrimônio lançado
//   (contas em dólar convertidas pela cotação daquele mês).
// - Alvo em "meses de gasto" = meses × gasto médio mensal (últimos 12 meses
//   fechados com lançamentos), o mesmo da regra "Reserva de emergência".
// =============================================================================

import { mesDe } from '../data/datas';
import type { Meta } from '../data/tipos';
import { gastoMedioMensal, seriePatrimonio } from './patrimonio';
import type { Base } from './totais';

export interface ProgressoMeta {
  meta: Meta;
  /** Mês do saldo usado (null = nenhum saldo lançado ainda). */
  mes: string | null;
  saldo: number;
  /** Alvo em centavos (null = alvo em meses sem histórico de gastos). */
  alvo: number | null;
  /** saldo ÷ alvo, limitado a 0 no mínimo (pode passar de 1). */
  fracao: number | null;
  falta: number | null;
  /** Só para alvo em meses: o gasto médio usado. */
  gastoMedio: number | null;
}

export function progressoMeta(base: Base, meta: Meta, hoje: string): ProgressoMeta {
  const ponto = seriePatrimonio(base).filter((p) => p.riqueza !== null && p.mes <= mesDe(hoje)).at(-1);
  const saldo = ponto ? meta.contas.reduce((s, c) => s + (ponto.porConta[c] ?? 0), 0) : 0;
  let alvo: number | null;
  let gastoMedio: number | null = null;
  if (meta.alvo.tipo === 'valor') {
    alvo = meta.alvo.centavos;
  } else {
    gastoMedio = gastoMedioMensal(base, hoje);
    alvo = gastoMedio && gastoMedio > 0 ? Math.round(meta.alvo.meses * gastoMedio) : null;
  }
  return {
    meta,
    mes: ponto?.mes ?? null,
    saldo,
    alvo,
    fracao: alvo ? Math.max(0, saldo / alvo) : null,
    falta: alvo === null ? null : Math.max(0, alvo - saldo),
    gastoMedio,
  };
}

export function progressoMetas(base: Base, metas: readonly Meta[] | undefined, hoje: string): ProgressoMeta[] {
  return (metas ?? []).map((m) => progressoMeta(base, m, hoje));
}
