// Lançamentos de gasto do período muito acima do normal da categoria
// (> média + 2 desvios-padrão, com ≥ 5 lançamentos no histórico da categoria).
import type { Chave, Lancamento } from '../../data/tipos';
import { nomeDaCategoria } from '../../metrics/categorias';
import { desvioPadrao, media } from '../../metrics/estatistica';
import { dentroDoPeriodo } from '../../metrics/periodo';
import { diaMes, frase, GASTOS, N, R } from '../apoio';
import type { Regra } from '../tipos';

export const AMOSTRAS_MINIMAS = 5;

export const lancamentosAnomalos: Regra = ({ base, periodo }) => {
  // Histórico de cada categoria de gasto (estornos/valores negativos ficam de fora).
  const historico = new Map<Chave, number[]>();
  for (const l of base.lancamentos) {
    if (!GASTOS.includes(l.classificacao) || !l.categoriaChave || l.valorCentavos <= 0) continue;
    historico.set(l.categoriaChave, [...(historico.get(l.categoriaChave) ?? []), l.valorCentavos]);
  }
  const limites = new Map<Chave, { media: number; limite: number }>();
  for (const [chave, valores] of historico) {
    if (valores.length < AMOSTRAS_MINIMAS) continue;
    const m = media(valores)!;
    const dp = desvioPadrao(valores) ?? 0;
    if (dp > 0) limites.set(chave, { media: m, limite: m + 2 * dp });
  }

  const anomalos: { l: Lancamento; media: number; limite: number }[] = [];
  for (const l of base.lancamentos) {
    if (!l.categoriaChave || !dentroDoPeriodo(l.data, periodo)) continue;
    const lim = limites.get(l.categoriaChave);
    if (lim && l.valorCentavos > lim.limite) anomalos.push({ l, ...lim });
  }
  anomalos.sort((a, b) => b.l.valorCentavos - b.media - (a.l.valorCentavos - a.media));
  const [maior] = anomalos;
  if (!maior) return null;

  const { l } = maior;
  const nome = nomeDaCategoria(base, l.categoriaChave!);
  const texto = frase`Em ${diaMes(l.data)}: ${R(l.valorCentavos)} em ${nome}${l.observacao ? ` (${l.observacao})` : ''}, ${N(l.valorCentavos / maior.media, 1)}× o valor médio dessa categoria (${R(maior.media)}).`;
  if (anomalos.length > 1) texto.push(` Há mais ${anomalos.length - 1} lançamento(s) fora do padrão no período.`);
  return {
    id: 'lancamentosAnomalos',
    titulo: anomalos.length > 1 ? `${anomalos.length} gastos fora do padrão` : 'Gasto fora do padrão',
    destaque: frase`${R(l.valorCentavos)}`,
    texto,
    severidade: 'atencao',
    impacto: l.valorCentavos - Math.round(maior.media),
    filtro: { periodo, categorias: [l.categoriaChave!], valorMin: Math.floor(maior.limite) },
  };
};
