// Projeção da poupança (receita − gastos) do ano até dezembro, mantendo a
// média dos meses já fechados do ano. Precisa de ≥ 3 meses fechados no ano.
import { totaisPorMes } from '../../metrics/totais';
import { frase, mesesFechados, R } from '../apoio';
import type { Regra } from '../tipos';

export const projecaoFimDoAno: Regra = (ctx) => {
  const ano = ctx.hoje.slice(0, 4);
  const meses = mesesFechados(ctx).filter((m) => m.startsWith(ano));
  if (meses.length < 3) return null;
  const porMes = totaisPorMes(ctx.base, meses);
  const acumulado = meses.reduce((s, m) => s + porMes.get(m)!.poupanca, 0);
  const mediaMensal = acumulado / meses.length;
  const restantes = 12 - Number(ctx.hoje.slice(5, 7)) + 1; // inclui o mês atual
  const projecao = Math.round(acumulado + mediaMensal * restantes);
  return {
    id: 'projecaoFimDoAno',
    titulo: `Projeção para o fim de ${ano}`,
    destaque: frase`${R(projecao)}`,
    texto: frase`Mantendo a média de ${R(mediaMensal)} por mês, você termina ${ano} com ${R(projecao)} de poupança (receita − gastos). Até agora: ${R(acumulado)} em ${meses.length} meses fechados.`,
    severidade: projecao >= 0 ? 'positivo' : 'alerta',
    impacto: projecao,
  };
};
