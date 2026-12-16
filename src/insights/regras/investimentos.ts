// Investimentos do período: % da receita investida, aporte médio por mês e
// quanto o patrimônio mudou. Referência: investir ≥ 10% da receita.
import { mesDe } from '../../data/datas';
import { resumoPatrimonioNoPeriodo } from '../../metrics/patrimonio';
import { quantidadeDeMeses } from '../../metrics/periodo';
import { totaisDoPeriodo } from '../../metrics/totais';
import { frase, P, R } from '../apoio';
import type { Regra } from '../tipos';

export const REFERENCIA_INVESTIMENTO = 0.1;

export const investimentos: Regra = ({ base, periodo }) => {
  const t = totaisDoPeriodo(base, periodo);
  const pat = resumoPatrimonioNoPeriodo(base, mesDe(periodo.inicio), mesDe(periodo.fim));
  if (t.investido === 0 && !pat) return null;
  if (t.receita <= 0) return null;
  const participacao = t.investido / t.receita;
  const meses = quantidadeDeMeses(periodo);
  const texto = frase`Você investiu ${R(t.investido)} no período (${P(participacao)} da receita), média de ${R(t.investido / meses)} por mês.`;
  if (pat && pat.inicio.mes !== pat.atual.mes) {
    texto.push(...frase` O patrimônio ${pat.crescimento >= 0 ? 'cresceu' : 'caiu'} ${R(Math.abs(pat.crescimento))} entre os saldos informados.`);
  }
  return {
    id: 'investimentos',
    titulo: t.investido <= 0 ? 'Nenhum aporte no período' : participacao >= REFERENCIA_INVESTIMENTO ? 'Investindo bem' : 'Investimentos abaixo de 10% da receita',
    destaque: frase`${P(participacao)} da receita`,
    texto,
    severidade: t.investido <= 0 ? 'atencao' : participacao >= REFERENCIA_INVESTIMENTO ? 'positivo' : 'info',
    impacto: t.investido,
    filtro: { periodo, classificacoes: ['Investimentos'] },
  };
};
