// Quanto as 3 maiores categorias concentram dos gastos do período.
// Impacto = economia se cortar 10% delas.
import { rankingCategorias } from '../../metrics/categorias';
import { totaisDoPeriodo } from '../../metrics/totais';
import { frase, listaNomes, P, R } from '../apoio';
import type { Regra } from '../tipos';

export const concentracaoTop3: Regra = ({ base, periodo }) => {
  const t = totaisDoPeriodo(base, periodo);
  if (t.gastos <= 0) return null;
  const top = rankingCategorias(base, t, null).filter((i) => i.valor > 0).slice(0, 3);
  if (top.length < 3) return null;
  const soma = top.reduce((s, i) => s + i.valor, 0);
  const participacao = soma / t.gastos;
  const economia = Math.round(soma * 0.1);
  return {
    id: 'concentracaoTop3',
    titulo: `3 categorias somam ${Math.round(participacao * 100)}% dos gastos`,
    destaque: frase`${P(participacao)}`,
    texto: frase`${listaNomes(top.map((i) => i.nome))} somam ${R(soma)} no período. Reduzir 10% nelas economizaria ${R(economia)}.`,
    severidade: 'info',
    impacto: economia,
    filtro: { periodo, categorias: top.map((i) => i.chave) },
  };
};
