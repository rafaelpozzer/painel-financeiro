// Meses do período com gasto total muito acima do normal
// (> média + 2 desvios-padrão dos meses fechados; precisa de ≥ 6 meses).
import { categoriasDeGasto } from '../../metrics/categorias';
import { desvioPadrao, media } from '../../metrics/estatistica';
import { mesesDoPeriodo, periodoDeMeses, rotuloMesLongo } from '../../metrics/periodo';
import { totaisPorMes } from '../../metrics/totais';
import { frase, GASTOS, mesesFechados, R } from '../apoio';
import type { Regra } from '../tipos';

export const mesesAtipicos: Regra = (ctx) => {
  const { base, periodo } = ctx;
  const fechados = mesesFechados(ctx);
  if (fechados.length < 6) return null;
  const porMes = totaisPorMes(base, fechados);
  const gastos = fechados.map((m) => porMes.get(m)!.gastos);
  const m = media(gastos)!;
  const dp = desvioPadrao(gastos) ?? 0;
  const limite = m + 2 * dp;

  const doPeriodo = new Set(mesesDoPeriodo(periodo));
  const atipicos = fechados
    .filter((mes) => doPeriodo.has(mes) && porMes.get(mes)!.gastos > limite)
    .sort((a, b) => porMes.get(b)!.gastos - porMes.get(a)!.gastos);
  const [pior] = atipicos;
  if (!pior || dp === 0) return null;

  const t = porMes.get(pior)!;
  const maiorCategoria = categoriasDeGasto(base)
    .map((c) => ({ nome: c.nome, valor: t.porCategoria[c.chave] ?? 0 }))
    .sort((a, b) => b.valor - a.valor)[0];
  const texto = frase`Em ${rotuloMesLongo(pior)} você gastou ${R(t.gastos)}, bem acima da média mensal de ${R(m)}.`;
  if (maiorCategoria) texto.push(...frase` O maior gasto foi ${maiorCategoria.nome} (${R(maiorCategoria.valor)}).`);
  return {
    id: 'mesesAtipicos',
    titulo: 'Mês com gasto fora do normal',
    destaque: frase`+${R(t.gastos - m)}`,
    texto,
    severidade: 'atencao',
    impacto: Math.round(t.gastos - m),
    filtro: { periodo: periodoDeMeses(pior, pior), classificacoes: GASTOS },
  };
};
