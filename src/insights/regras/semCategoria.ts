// Lançamentos "Sem categoria" no período (fluxo que não existe na aba de
// categorias, ou em branco). Eles ficam FORA de receitas e gastos — um gasto
// sem categoria não é somado, então a poupança parece maior do que é.
// Impacto = |total| por mês do período.
import { lancamentosDoPeriodo } from '../../metrics/totais';
import { frase, porMes, R } from '../apoio';
import type { Regra } from '../tipos';

export const semCategoria: Regra = ({ base, periodo }) => {
  const lista = lancamentosDoPeriodo(base, periodo).filter((l) => l.classificacao === 'Sem categoria');
  if (lista.length === 0) return null;
  const total = lista.reduce((s, l) => s + l.valorCentavos, 0);
  const n = lista.length;
  return {
    id: 'semCategoria',
    titulo: n === 1 ? '1 lançamento sem categoria' : `${n} lançamentos sem categoria`,
    destaque: frase`${R(total)}`,
    texto: frase`${n === 1 ? 'Há 1 lançamento' : `Há ${n} lançamentos`} sem categoria no período, somando ${R(total)}. Eles ficam fora das receitas e dos gastos, então a sua poupança pode estar parecendo maior do que é. Corrija o fluxo para que entrem nas contas.`,
    severidade: 'atencao',
    impacto: porMes(Math.abs(total), periodo),
    filtro: { periodo, classificacoes: ['Sem categoria'] },
  };
};
