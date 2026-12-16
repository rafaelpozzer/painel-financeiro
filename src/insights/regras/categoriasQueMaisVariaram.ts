// Categoria de gasto que mais mudou contra o período de comparação.
// Precisa de período de comparação com lançamentos. Ignora mudanças < R$ 50.
// Impacto = mudança em R$ por mês do período.
import { rankingCategorias } from '../../metrics/categorias';
import { totaisDoPeriodo } from '../../metrics/totais';
import { frase, P, porMes, R } from '../apoio';
import type { Regra } from '../tipos';

const MINIMO = 5000; // R$ 50,00

export const categoriasQueMaisVariaram: Regra = ({ base, periodo, comparacao }) => {
  if (!comparacao) return null;
  const antes = totaisDoPeriodo(base, comparacao);
  if (antes.quantidade === 0) return null;
  const agora = totaisDoPeriodo(base, periodo);
  const itens = rankingCategorias(base, agora, antes)
    .filter((i) => i.variacao && Math.abs(i.variacao.delta) >= MINIMO)
    .sort((a, b) => Math.abs(b.variacao!.delta) - Math.abs(a.variacao!.delta));
  const [maior, segundo] = itens;
  if (!maior) return null;

  const v = maior.variacao!;
  const subiu = v.delta > 0;
  const texto = [
    ...frase`${maior.nome} ${subiu ? 'subiu' : 'caiu'} de ${R(v.anterior)} para ${R(v.atual)}`,
    ...(v.pct === null ? [] : frase` (${P(Math.abs(v.pct))})`),
    ' em relação ao período de comparação.',
  ];
  if (segundo) {
    const s = segundo.variacao!;
    texto.push(...frase` Em seguida: ${segundo.nome} (${s.delta > 0 ? '+' : '−'}${R(Math.abs(s.delta))}).`);
  }
  return {
    id: 'categoriasQueMaisVariaram',
    titulo: `${maior.nome} ${subiu ? 'subiu' : 'caiu'}`,
    destaque: frase`${subiu ? '+' : '−'}${R(Math.abs(v.delta))}`,
    texto,
    severidade: subiu ? 'atencao' : 'positivo',
    impacto: porMes(v.delta, periodo), // R$ por mês do período
    filtro: { periodo, categorias: [maior.chave] },
  };
};
