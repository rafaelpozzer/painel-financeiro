// Sazonalidade: meses do ano que costumam ser mais caros (média por mês do
// calendário). Precisa de ≥ 12 meses fechados. Se o próximo mês é um dos
// caros, vira um aviso para se preparar.
import { mesDe, somarMeses } from '../../data/datas';
import { media } from '../../metrics/estatistica';
import { totaisPorMes } from '../../metrics/totais';
import { frase, mesesFechados, NOMES_MESES, R } from '../apoio';
import type { Regra } from '../tipos';

export const sazonalidade: Regra = (ctx) => {
  const meses = mesesFechados(ctx);
  if (meses.length < 12) return null;
  const porMes = totaisPorMes(ctx.base, meses);
  const geral = media(meses.map((m) => porMes.get(m)!.gastos))!;
  const porCalendario = Array.from({ length: 12 }, (_, i) => {
    const doMes = meses.filter((m) => Number(m.slice(5, 7)) === i + 1).map((m) => porMes.get(m)!.gastos);
    return { indice: i, media: media(doMes) };
  })
    .filter((x): x is { indice: number; media: number } => x.media !== null)
    .sort((a, b) => b.media - a.media);
  const [primeiro, segundo] = porCalendario;
  if (!primeiro || !segundo || primeiro.media < geral * 1.05) return null;

  const proximo = Number(somarMeses(mesDe(ctx.hoje), 1).slice(5, 7)) - 1;
  const caroEmBreve = [primeiro.indice, segundo.indice].includes(proximo);
  const texto = frase`Na média, ${NOMES_MESES[primeiro.indice]!} (${R(primeiro.media)}) e ${NOMES_MESES[segundo.indice]!} (${R(segundo.media)}) são seus meses mais caros. A média geral é ${R(geral)} por mês.`;
  if (caroEmBreve) texto.push(` ${NOMES_MESES[proximo]![0]!.toUpperCase()}${NOMES_MESES[proximo]!.slice(1)} está chegando: vale se preparar.`);
  return {
    id: 'sazonalidade',
    titulo: caroEmBreve ? 'Um mês caro está chegando' : 'Seus meses mais caros',
    destaque: frase`+${R(primeiro.media - geral)}`,
    texto,
    severidade: caroEmBreve ? 'atencao' : 'info',
    impacto: Math.round(primeiro.media - geral),
  };
};
