// =============================================================================
// Registro das regras de insight. Para criar um insight novo:
//   1. escreva a função em src/insights/regras/<nome>.ts (veja as existentes);
//   2. acrescente-a na lista REGRAS abaixo;
//   3. escreva um teste em tests/insights/.
// =============================================================================

import { categoriasQueMaisVariaram } from './regras/categoriasQueMaisVariaram';
import { concentracaoTop3 } from './regras/concentracaoTop3';
import { custoAssinaturas } from './regras/custoAssinaturas';
import { investimentos } from './regras/investimentos';
import { lancamentosAnomalos } from './regras/lancamentosAnomalos';
import { lazerVsMeta } from './regras/lazerVsMeta';
import { mesesAtipicos } from './regras/mesesAtipicos';
import { mesmoMesAnoPassado } from './regras/mesmoMesAnoPassado';
import { faltaParaEstourar, orcamentoEstourado } from './regras/orcamento';
import { projecaoFimDoAno } from './regras/projecaoFimDoAno';
import { rendaExtra } from './regras/rendaExtra';
import { reservaEmergencia } from './regras/reservaEmergencia';
import { sazonalidade } from './regras/sazonalidade';
import { taxaPoupancaVsMedia12m } from './regras/taxaPoupancaVsMedia12m';
import type { ContextoInsight, Insight, Regra, Severidade } from './tipos';

export const REGRAS: Regra[] = [
  taxaPoupancaVsMedia12m,
  categoriasQueMaisVariaram,
  mesmoMesAnoPassado,
  orcamentoEstourado,
  faltaParaEstourar,
  lancamentosAnomalos,
  mesesAtipicos,
  concentracaoTop3,
  lazerVsMeta,
  rendaExtra,
  reservaEmergencia,
  investimentos,
  custoAssinaturas,
  projecaoFimDoAno,
  sazonalidade,
];

const PRIORIDADE: Record<Severidade, number> = { alerta: 0, atencao: 1, positivo: 2, info: 3 };

/** Ordena por |impacto em R$|; empate → alerta > atenção > positivo > info. */
export function ordenarInsights(lista: Insight[]): Insight[] {
  return [...lista].sort(
    (a, b) => Math.abs(b.impacto) - Math.abs(a.impacto) || PRIORIDADE[a.severidade] - PRIORIDADE[b.severidade],
  );
}

/**
 * Roda todas as regras. Uma regra com erro é ignorada (e informada em
 * `falhas`) para não derrubar a tela inteira.
 */
export function gerarInsights(ctx: ContextoInsight, regras: Regra[] = REGRAS): { insights: Insight[]; falhas: string[] } {
  const insights: Insight[] = [];
  const falhas: string[] = [];
  for (const regra of regras) {
    try {
      const r = regra(ctx);
      if (r) insights.push(r);
    } catch (e) {
      falhas.push(`${regra.name || 'regra'}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { insights: ordenarInsights(insights), falhas };
}
