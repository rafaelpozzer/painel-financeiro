// Meses do período com gasto total muito acima do normal.
//
// - Só meses FECHADOS com lançamentos (o mês em andamento fica de fora).
// - "Deixa um de fora": cada mês é comparado com os OUTROS meses fechados
//   (senão o próprio mês caro puxa a média para cima e se esconde).
//   Precisa de ≥ 6 outros meses.
// - Fora do normal: gasto > média + 2 desvios-padrão dos outros meses. O
//   desvio tem um mínimo de 10% da média, para que meses quase iguais não
//   acusem qualquer diferença pequena (na prática: > 20% acima da média).
// Impacto = gasto do mês − média (R$ num mês).
import { categoriasDeGasto } from '../../metrics/categorias';
import { desvioPadrao, media } from '../../metrics/estatistica';
import { mesesDoPeriodo, periodoDeMeses, rotuloMesLongo } from '../../metrics/periodo';
import { totaisPorMes } from '../../metrics/totais';
import { frase, GASTOS, mesesFechados, R } from '../apoio';
import type { Regra } from '../tipos';

export const MESES_MINIMOS_ATIPICOS = 6;
export const DESVIO_MINIMO_RELATIVO = 0.1;

export const mesesAtipicos: Regra = (ctx) => {
  const { base, periodo } = ctx;
  const fechados = mesesFechados(ctx);
  if (fechados.length - 1 < MESES_MINIMOS_ATIPICOS) return null;
  const porMes = totaisPorMes(base, fechados);
  const gastoDe = (m: string) => porMes.get(m)!.gastos;

  const doPeriodo = new Set(mesesDoPeriodo(periodo));
  const atipicos: { mes: string; media: number }[] = [];
  for (const mes of fechados) {
    if (!doPeriodo.has(mes)) continue;
    const outros = fechados.filter((m) => m !== mes).map(gastoDe);
    const m = media(outros)!;
    const dp = Math.max(desvioPadrao(outros) ?? 0, DESVIO_MINIMO_RELATIVO * Math.abs(m));
    if (dp > 0 && gastoDe(mes) > m + 2 * dp) atipicos.push({ mes, media: m });
  }
  atipicos.sort((a, b) => gastoDe(b.mes) - b.media - (gastoDe(a.mes) - a.media));
  const [pior] = atipicos;
  if (!pior) return null;

  const t = porMes.get(pior.mes)!;
  const maiorCategoria = categoriasDeGasto(base)
    .map((c) => ({ nome: c.nome, valor: t.porCategoria[c.chave] ?? 0 }))
    .sort((a, b) => b.valor - a.valor)[0];
  const texto = frase`Em ${rotuloMesLongo(pior.mes)} você gastou ${R(t.gastos)}, bem acima da média dos outros meses (${R(pior.media)}).`;
  if (maiorCategoria) texto.push(...frase` O maior gasto foi ${maiorCategoria.nome} (${R(maiorCategoria.valor)}).`);
  if (atipicos.length > 1) texto.push(` Outros ${atipicos.length - 1} mês(es) do período também ficaram fora do normal.`);
  return {
    id: 'mesesAtipicos',
    titulo: 'Mês com gasto fora do normal',
    destaque: frase`+${R(t.gastos - pior.media)}`,
    texto,
    severidade: 'atencao',
    impacto: Math.round(t.gastos - pior.media),
    filtro: { periodo: periodoDeMeses(pior.mes, pior.mes), classificacoes: GASTOS },
  };
};
