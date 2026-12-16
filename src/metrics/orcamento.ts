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
// - No mês atual, projeta o gasto até o fim do mês pelo ritmo até hoje.
// =============================================================================

import { diasNoMes, mesDe } from '../data/datas';
import type { Chave, Classificacao, Orcamento } from '../data/tipos';
import { razao } from './comparacao';
import { nomeDoTipo } from './categorias';
import { totaisPorMes, type Base } from './totais';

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
}

/** A partir de 80% do planejado fica "atenção"; acima de 100%, "estourado". */
export const LIMITE_ATENCAO = 0.8;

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
  const projetar = (v: number) => (ehMesAtual && fracaoDoMes > 0 ? Math.round(v / fracaoDoMes) : null);

  const itens: ItemOrcamento[] = Object.entries(orc.percentuais).map(([tipoChave, percentual]) => {
    const planejado = Math.round(renda * percentual);
    const realizado = t.porTipo[tipoChave] ?? 0;
    const projecao = projetar(realizado);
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
      projecao: projetar(realizado),
      status: status(realizado, planejado),
    },
    fracaoDoMes,
  };
}
