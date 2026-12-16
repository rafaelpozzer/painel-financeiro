// Investimentos do período: % da receita investida, aporte médio por mês e
// quanto o patrimônio mudou. Referência: investir ≥ 10% da receita.
//
// - Mês em andamento: não é julgado como se estivesse completo. Se o período
//   é só o mês atual, o card apenas informa o que foi investido até hoje
//   (severidade "info"); se há outros meses, o mês atual fica de fora.
// - Resgates (aportes negativos) maiores que os aportes: "resgate líquido".
// Impacto = (investido − 10% da receita) por mês: quanto falta (ou sobra)
// por mês em relação à referência.
import { resumoPatrimonioNoPeriodo } from '../../metrics/patrimonio';
import { mesesCompletosDoPeriodo, soMesIncompleto } from '../../metrics/mesParcial';
import { mesesDoPeriodo } from '../../metrics/periodo';
import { lancamentosDoPeriodo, totaisDe } from '../../metrics/totais';
import { frase, P, R } from '../apoio';
import type { Insight, Regra } from '../tipos';

export const REFERENCIA_INVESTIMENTO = 0.1;

export const investimentos: Regra = ({ base, periodo, hoje }) => {
  const parcial = soMesIncompleto(periodo, hoje);
  const meses = parcial ? mesesDoPeriodo(periodo) : mesesCompletosDoPeriodo(periodo, hoje);
  if (meses.length === 0) return null;
  const avaliados = new Set(meses);
  const t = totaisDe(lancamentosDoPeriodo(base, periodo).filter((l) => avaliados.has(l.mes)));
  const pat = resumoPatrimonioNoPeriodo(base, meses[0]!, meses[meses.length - 1]!);
  if (t.investido === 0 && !pat) return null;
  if (t.receita <= 0) return null;

  const participacao = t.investido / t.receita;
  const filtro = { periodo, classificacoes: ['Investimentos' as const] };
  const impacto = Math.round((t.investido - REFERENCIA_INVESTIMENTO * t.receita) / meses.length);

  // Mês em andamento sozinho: só informa, sem julgar.
  if (parcial) {
    return {
      id: 'investimentos',
      titulo: 'Investimentos do mês até agora',
      destaque: frase`${R(t.investido)}`,
      texto: t.investido >= 0
        ? frase`Até hoje você investiu ${R(t.investido)} neste mês (${P(participacao)} da receita recebida até agora). O mês ainda não terminou, então ainda não comparamos com a referência de 10%.`
        : frase`Até hoje você resgatou ${R(-t.investido)} a mais do que aportou neste mês. O mês ainda não terminou.`,
      severidade: 'info',
      impacto: 0,
      filtro,
    };
  }

  const texto =
    t.investido < 0
      ? frase`Você resgatou ${R(-t.investido)} a mais do que aportou no período (média de ${R(-t.investido / meses.length)} por mês). Resgates reduzem o que está rendendo para o futuro.`
      : frase`Você investiu ${R(t.investido)} no período (${P(participacao)} da receita), média de ${R(t.investido / meses.length)} por mês.`;
  if (pat && pat.inicio.mes !== pat.atual.mes) {
    texto.push(...frase` O patrimônio ${pat.crescimento >= 0 ? 'cresceu' : 'caiu'} ${R(Math.abs(pat.crescimento))} entre os saldos informados.`);
  }
  if (meses.length < mesesDoPeriodo(periodo).length) texto.push(' O mês em andamento ficou de fora da conta.');

  let titulo: string;
  let severidade: Insight['severidade'];
  if (t.investido < 0) [titulo, severidade] = ['Resgates maiores que os aportes', 'atencao'];
  else if (t.investido === 0) [titulo, severidade] = ['Nenhum aporte no período', 'atencao'];
  else if (participacao >= REFERENCIA_INVESTIMENTO) [titulo, severidade] = ['Investindo bem', 'positivo'];
  else [titulo, severidade] = ['Investimentos abaixo de 10% da receita', 'info'];

  return {
    id: 'investimentos',
    titulo,
    destaque: t.investido < 0 ? frase`−${R(-t.investido)}` : frase`${P(participacao)} da receita`,
    texto,
    severidade,
    impacto,
    filtro,
  };
};
