// Quanto as 3 maiores categorias concentram dos gastos do período.
//
// - Denominador = soma das categorias com valor POSITIVO (a mesma base das
//   3 maiores). Assim estornos de outra categoria não fazem a participação
//   passar de 100%.
// - A sugestão "reduzir 10%" só vale para gastos que dá para cortar: fica de
//   fora o que é Necessidades básicas, Longo prazo ou Investimentos (aluguel
//   não se reduz de um mês para o outro).
// Impacto = economia mensal ao cortar 10% das categorias cortáveis do top 3
// (0 se nenhuma delas é cortável — aí a regra só informa).
import { rankingCategorias } from '../../metrics/categorias';
import { TIPOS, totaisDoPeriodo } from '../../metrics/totais';
import { frase, listaNomes, P, porMes, R } from '../apoio';
import type { Regra } from '../tipos';

/** Tipos de fluxo em que não faz sentido sugerir um corte rápido. */
const NAO_CORTAVEIS: string[] = [TIPOS.essenciais, TIPOS.longoPrazo, TIPOS.investimentos];

export const concentracaoTop3: Regra = ({ base, periodo }) => {
  const t = totaisDoPeriodo(base, periodo);
  const positivas = rankingCategorias(base, t, null).filter((i) => i.valor > 0);
  const totalPositivo = positivas.reduce((s, i) => s + i.valor, 0);
  if (totalPositivo <= 0) return null;
  const top = positivas.slice(0, 3);
  if (top.length < 3) return null;
  const soma = top.reduce((s, i) => s + i.valor, 0);
  const participacao = soma / totalPositivo;

  const cortaveis = top.filter((i) => !NAO_CORTAVEIS.includes(i.tipoChave));
  const economia = Math.round(cortaveis.reduce((s, i) => s + i.valor, 0) * 0.1);
  const texto = frase`${listaNomes(top.map((i) => i.nome))} somam ${R(soma)} no período.`;
  if (cortaveis.length > 0) {
    texto.push(...frase` Reduzir 10% em ${listaNomes(cortaveis.map((i) => i.nome))} economizaria ${R(economia)}.`);
  }
  return {
    id: 'concentracaoTop3',
    titulo: `3 categorias somam ${Math.round(participacao * 100)}% dos gastos`,
    destaque: frase`${P(participacao)}`,
    texto,
    severidade: 'info',
    impacto: porMes(economia, periodo),
    filtro: { periodo, categorias: top.map((i) => i.chave) },
  };
};
