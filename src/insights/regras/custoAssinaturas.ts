// Custo das assinaturas: categorias do tipo Lazer com "assinatura" no nome.
// Média dos últimos 12 meses fechados (≥ 3) × 12 = custo por ano.
// Impacto = custo médio por MÊS (para comparar com as outras regras).
import { TIPOS, totaisPorMes } from '../../metrics/totais';
import { periodoDeMeses } from '../../metrics/periodo';
import { frase, mesesFechados, R } from '../apoio';
import type { Regra } from '../tipos';

export const custoAssinaturas: Regra = (ctx) => {
  const cats = ctx.base.categorias.filter((c) => c.tipoChave === TIPOS.naoEssenciais && c.chave.includes('assinatura'));
  if (cats.length === 0) return null;
  const meses = mesesFechados(ctx).slice(-12);
  if (meses.length < 3) return null;
  const porMes = totaisPorMes(ctx.base, meses);
  const valores = meses.map((m) => cats.reduce((s, c) => s + (porMes.get(m)!.porCategoria[c.chave] ?? 0), 0));
  const mediaMensal = valores.reduce((s, v) => s + v, 0) / meses.length;
  if (mediaMensal <= 0) return null;
  const ultimo = valores[valores.length - 1]!;
  const texto = frase`Na média dos últimos ${meses.length} meses, assinaturas custam ${R(mediaMensal)} por mês: ${R(mediaMensal * 12)} por ano.`;
  if (ultimo > mediaMensal * 1.1) texto.push(...frase` No último mês fechado foram ${R(ultimo)}, acima da média.`);
  return {
    id: 'custoAssinaturas',
    titulo: 'Quanto custam suas assinaturas',
    destaque: frase`${R(mediaMensal * 12)}/ano`,
    texto,
    severidade: ultimo > mediaMensal * 1.1 ? 'atencao' : 'info',
    impacto: Math.round(mediaMensal), // custo por mês (o texto mostra o anual)
    filtro: { periodo: periodoDeMeses(meses[0]!, meses[meses.length - 1]!), categorias: cats.map((c) => c.chave) },
  };
};
