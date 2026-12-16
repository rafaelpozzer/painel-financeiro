// Renda extra (tudo que não é salário): participação na receita e tendência.
// A tendência usa só meses FECHADOS que têm lançamentos (um mês vazio, que
// você não preencheu, não é "renda extra zero"): os do período, ou, se forem
// menos de 3, os 6 últimos com dados até o mês em foco. Com menos de 3 meses
// reais, não diz nada.
// Impacto = tendência em R$ por mês.
import { mesDe } from '../../data/datas';
import { chaveDoSalario, categoriasDeReceita, resumoReceitas, tendenciaRendaExtra } from '../../metrics/receitas';
import { mesesDoPeriodo } from '../../metrics/periodo';
import { mesesComDados, totaisDoPeriodo } from '../../metrics/totais';
import { frase, mesFoco, P, R } from '../apoio';
import type { Regra } from '../tipos';

const ESTAVEL = 1000; // menos de R$ 10/mês de variação = estável
export const MESES_MINIMOS_RENDA_EXTRA = 3;

export const rendaExtra: Regra = (ctx) => {
  const { base, periodo, hoje } = ctx;
  const atual = mesDe(hoje);
  const comDados = mesesComDados(base).filter((m) => m < atual);
  const temDados = new Set(comDados);
  let meses = mesesDoPeriodo(periodo).filter((m) => temDados.has(m));
  if (meses.length < MESES_MINIMOS_RENDA_EXTRA) {
    const foco = mesFoco(ctx);
    meses = comDados.filter((m) => m <= foco).slice(-6);
  }
  if (meses.length < MESES_MINIMOS_RENDA_EXTRA) return null;
  const tendencia = tendenciaRendaExtra(base, meses);
  const r = resumoReceitas(base, totaisDoPeriodo(base, periodo));
  if (tendencia === null || r.total <= 0) return null;
  if (r.extra === 0 && Math.abs(tendencia) < ESTAVEL) return null;

  const estavel = Math.abs(tendencia) < ESTAVEL;
  const kSalario = chaveDoSalario(base);
  const texto = r.extra === 0
    ? frase`Nenhuma renda extra no período. `
    : frase`Renda extra de ${R(r.extra)} no período (${P(r.participacaoExtra ?? 0)} da receita). `;
  texto.push(...(estavel
    ? frase`Nos últimos ${meses.length} meses com lançamentos ela ficou estável.`
    : frase`Nos últimos ${meses.length} meses com lançamentos ela está em ${tendencia > 0 ? 'alta' : 'queda'}: ${tendencia > 0 ? '+' : '−'}${R(Math.abs(tendencia))} por mês, em média.`));
  return {
    id: 'rendaExtra',
    titulo: estavel ? 'Renda extra estável' : tendencia > 0 ? 'Renda extra em alta' : 'Renda extra em queda',
    destaque: frase`${R(r.extra)}`,
    texto,
    severidade: estavel ? 'info' : tendencia > 0 ? 'positivo' : 'atencao',
    impacto: Math.round(tendencia), // R$ por mês
    filtro: { periodo, categorias: categoriasDeReceita(base).map((c) => c.chave).filter((k) => k !== kSalario) },
  };
};
