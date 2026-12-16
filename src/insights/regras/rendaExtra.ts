// Renda extra (tudo que não é salário): participação na receita e tendência.
// Precisa de ≥ 3 meses fechados (usa os do período, ou os 6 últimos).
import { mesDe, somarMeses } from '../../data/datas';
import { chaveDoSalario, categoriasDeReceita, resumoReceitas, tendenciaRendaExtra } from '../../metrics/receitas';
import { mesesDoPeriodo } from '../../metrics/periodo';
import { totaisDoPeriodo } from '../../metrics/totais';
import { frase, mesFoco, P, R } from '../apoio';
import type { Regra } from '../tipos';

const ESTAVEL = 1000; // menos de R$ 10/mês de variação = estável

export const rendaExtra: Regra = (ctx) => {
  const { base, periodo, hoje } = ctx;
  const atual = mesDe(hoje);
  let meses = mesesDoPeriodo(periodo).filter((m) => m < atual);
  if (meses.length < 3) {
    const fim = mesFoco(ctx) < atual ? mesFoco(ctx) : somarMeses(atual, -1);
    meses = Array.from({ length: 6 }, (_, i) => somarMeses(fim, i - 5));
  }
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
    ? frase`Nos últimos ${meses.length} meses ela ficou estável.`
    : frase`Nos últimos ${meses.length} meses ela está em ${tendencia > 0 ? 'alta' : 'queda'}: ${tendencia > 0 ? '+' : '−'}${R(Math.abs(tendencia))} por mês, em média.`));
  return {
    id: 'rendaExtra',
    titulo: estavel ? 'Renda extra estável' : tendencia > 0 ? 'Renda extra em alta' : 'Renda extra em queda',
    destaque: frase`${R(r.extra)}`,
    texto,
    severidade: estavel ? 'info' : tendencia > 0 ? 'positivo' : 'atencao',
    impacto: Math.round(tendencia * 12), // efeito em um ano
    filtro: { periodo, categorias: categoriasDeReceita(base).map((c) => c.chave).filter((k) => k !== kSalario) },
  };
};
