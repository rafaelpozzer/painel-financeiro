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
import { semCategoria } from './regras/semCategoria';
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
  semCategoria,
];

const PRIORIDADE: Record<Severidade, number> = { alerta: 0, atencao: 1, positivo: 2, info: 3 };

/**
 * Ordena primeiro pela GRAVIDADE (alerta > atenção > positivo > info) e,
 * dentro da mesma gravidade, pelo |impacto| em R$ por mês (maior primeiro).
 * Assim um alerta pequeno nunca fica escondido atrás de uma informação grande.
 */
export function ordenarInsights(lista: Insight[]): Insight[] {
  return [...lista].sort(
    (a, b) => PRIORIDADE[a.severidade] - PRIORIDADE[b.severidade] || Math.abs(b.impacto) - Math.abs(a.impacto),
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
