// =============================================================================
// Orçamento: planejado × realizado por tipo de fluxo num mês.
//
// Regras (iguais às da aba Orçamento):
// - Renda real = Renda prevista − Dívidas.
// - Planejado do tipo = Renda real × % do tipo.
// - Realizado = Σ dos lançamentos do tipo no mês (Investimentos = aportes).
// - "Total" soma só os tipos cuja classificação é Despesa (hoje:
//   Necessidades básicas, Educação e Lazer), deixando de fora Investimentos e
//   Longo Prazo, como na planilha (decisão da Fase 0).
// - No mês atual, projeta o fim do mês: gasto até hoje + o que você costuma
//   gastar do dia seguinte até o fim do mês (média dos últimos 6 meses com
//   lançamentos). Assim o aluguel pago no dia 5 não é "contado duas vezes".
//   Os meses têm tamanhos diferentes, então "depois de hoje" é medido pela
//   FRAÇÃO do mês: em 14/fev (50% do mês) contam os gastos feitos depois da
//   metade de cada mês anterior. No último dia do mês a projeção = realizado.
//   Sem histórico, usa o ritmo até hoje (regra de três), mas só a partir do
//   dia 7: antes disso há poucos dias para estimar um ritmo, e a projeção
//   fica igual ao realizado (sem prever estouro).
// =============================================================================

import { diasNoMes, mesDe } from '../data/datas';
import type { Chave, Classificacao, Orcamento } from '../data/tipos';
import { razao } from './comparacao';
import { nomeDoTipo } from './categorias';
import { mesesComDados, totaisPorMes, type Base } from './totais';

/** Metas editadas no app (só os campos alterados). Ficam salvas no aparelho. */
export interface EdicaoOrcamento {
  percentuais?: Record<Chave, number>;
  rendaPrevistaCentavos?: number;
  dividasCentavos?: number;
}

/** Junta as metas da planilha com as edições feitas no app (edição vence). */
export function aplicarEdicao(daPlanilha: Orcamento | null, edicao: EdicaoOrcamento | null): Orcamento | null {
  if (!daPlanilha && !edicao) return null;
  const base: Orcamento = daPlanilha ?? { percentuais: {}, nomesTipos: {}, rendaPrevistaCentavos: 0, dividasCentavos: 0 };
  if (!edicao) return base;
  return {
    percentuais: { ...base.percentuais, ...edicao.percentuais },
    nomesTipos: base.nomesTipos,
    rendaPrevistaCentavos: edicao.rendaPrevistaCentavos ?? base.rendaPrevistaCentavos,
    dividasCentavos: edicao.dividasCentavos ?? base.dividasCentavos,
  };
}

export function rendaReal(orc: Orcamento): number {
  return orc.rendaPrevistaCentavos - orc.dividasCentavos;
}

/** Soma dos percentuais (deveria dar 100%). */
export function somaPercentuais(orc: Orcamento): number {
  return Object.values(orc.percentuais).reduce((s, p) => s + p, 0);
}

/** Classificação de um tipo de fluxo (a das suas categorias). */
function classificacaoDoTipo(base: Base, tipoChave: Chave): Classificacao | null {
  return base.categorias.find((c) => c.tipoChave === tipoChave)?.classificacao ?? null;
}

export type StatusOrcamento = 'ok' | 'atencao' | 'estourado';

export interface ItemOrcamento {
  tipoChave: Chave;
  nome: string;
  percentual: number;
  planejado: number;
  realizado: number;
  /** planejado − realizado (negativo = estourou). */
  restante: number;
  /** realizado ÷ planejado. */
  usado: number | null;
  status: StatusOrcamento;
  /** Só no mês atual: gasto projetado até o fim do mês no ritmo de hoje. */
  projecao: number | null;
  /** Só no mês atual: status considerando a projeção. */
  statusProjetado: StatusOrcamento | null;
  entraNoTotal: boolean;
}

export interface ExecucaoOrcamento {
  mes: string;
  rendaReal: number;
  itens: ItemOrcamento[];
  total: { planejado: number; realizado: number; restante: number; usado: number | null; projecao: number | null; status: StatusOrcamento };
  /** Fração do mês já passada (1 para meses fechados). */
  fracaoDoMes: number;
  /**
   * Como a projeção foi feita (só no mês atual; null nos outros):
   * - 'historico': gasto até hoje + o típico do resto do mês nos meses anteriores;
   * - 'ritmo': sem histórico, regra de três pelo ritmo até hoje;
   * - 'realizado': sem histórico e antes do dia 7 — projeção = o já gasto.
   */
  metodoProjecao: MetodoProjecao | null;
}

export type MetodoProjecao = 'historico' | 'ritmo' | 'realizado';

/** A partir de 80% do planejado fica "atenção"; acima de 100%, "estourado". */
export const LIMITE_ATENCAO = 0.8;
export const MESES_HISTORICO_PROJECAO = 6;
/** Sem histórico, só projeta pelo ritmo a partir deste dia do mês. */
export const DIA_MINIMO_RITMO = 7;

/**
 * Média, por tipo de fluxo, do que foi gasto DEPOIS do dia `dia` nos últimos
 * meses com lançamentos antes de `mes`. null = sem histórico.
 * "Depois do dia" é comparado pela fração do mês (dia ÷ dias do mês), para
 * meses de tamanhos diferentes: o dia 28 de fevereiro (fim do mês) equivale
 * ao dia 31 de janeiro, e não ao dia 28 de janeiro.
 */
export function gastoTipicoAposODia(base: Base, mes: string, dia: number): Map<Chave, number> | null {
  const meses = mesesComDados(base).filter((m) => m < mes).slice(-MESES_HISTORICO_PROJECAO);
  if (meses.length === 0) return null;
  const doHistorico = new Set(meses);
  const fracaoHoje = dia / diasNoMes(mes);
  const soma = new Map<Chave, number>();
  for (const l of base.lancamentos) {
    if (!doHistorico.has(l.mes) || Number(l.data.slice(8, 10)) / diasNoMes(l.mes) <= fracaoHoje) continue;
    soma.set(l.tipoChave, (soma.get(l.tipoChave) ?? 0) + l.valorCentavos);
  }
  return new Map([...soma].map(([k, v]) => [k, Math.round(v / meses.length)]));
}

function status(valor: number, planejado: number): StatusOrcamento {
  if (planejado <= 0) return valor > 0 ? 'estourado' : 'ok';
  const u = valor / planejado;
  return u > 1 ? 'estourado' : u >= LIMITE_ATENCAO ? 'atencao' : 'ok';
}

/**
 * Planejado × realizado de um mês.
 * @param hoje "AAAA-MM-DD" — define se o mês é o atual (aí calcula o ritmo).
 */
export function execucaoOrcamento(base: Base, orc: Orcamento, mes: string, hoje: string): ExecucaoOrcamento {
  const t = totaisPorMes(base, [mes]).get(mes)!;
  const renda = rendaReal(orc);
  const ehMesAtual = mesDe(hoje) === mes;
  const dias = diasNoMes(mes);
  const fracaoDoMes = ehMesAtual ? Number(hoje.slice(8, 10)) / dias : mes < mesDe(hoje) ? 1 : 0;
  const tipico = ehMesAtual ? gastoTipicoAposODia(base, mes, Number(hoje.slice(8, 10))) : null;
  const metodoProjecao: MetodoProjecao | null = !ehMesAtual
    ? null
    : tipico
      ? 'historico'
      : Number(hoje.slice(8, 10)) >= DIA_MINIMO_RITMO
        ? 'ritmo'
        : 'realizado';
  const projetar = (tipo: Chave, v: number): number | null => {
    if (!ehMesAtual || fracaoDoMes <= 0) return null;
    if (metodoProjecao === 'historico') return v + (tipico!.get(tipo) ?? 0);
    if (metodoProjecao === 'ritmo') return Math.round(v / fracaoDoMes);
    return v; // 'realizado': cedo demais para estimar um ritmo
  };

  const itens: ItemOrcamento[] = Object.entries(orc.percentuais).map(([tipoChave, percentual]) => {
    const planejado = Math.round(renda * percentual);
    const realizado = t.porTipo[tipoChave] ?? 0;
    const projecao = projetar(tipoChave, realizado);
    return {
      tipoChave,
      nome: orc.nomesTipos[tipoChave] ?? nomeDoTipo(base, tipoChave),
      percentual,
      planejado,
      realizado,
      restante: planejado - realizado,
      usado: razao(realizado, planejado),
      status: status(realizado, planejado),
      projecao,
      statusProjetado: projecao === null ? null : status(projecao, planejado),
      entraNoTotal: classificacaoDoTipo(base, tipoChave) === 'Despesa',
    };
  });

  const noTotal = itens.filter((i) => i.entraNoTotal);
  const planejado = noTotal.reduce((s, i) => s + i.planejado, 0);
  const realizado = noTotal.reduce((s, i) => s + i.realizado, 0);
  return {
    mes,
    rendaReal: renda,
    itens,
    total: {
      planejado,
      realizado,
      restante: planejado - realizado,
      usado: razao(realizado, planejado),
      projecao: ehMesAtual ? noTotal.reduce((s, i) => s + (i.projecao ?? 0), 0) : null,
      status: status(realizado, planejado),
    },
    fracaoDoMes,
    metodoProjecao,
  };
}
