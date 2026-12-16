// Projeção da poupança (receita − gastos) do ano até dezembro.
//
// projeção = acumulado dos meses FECHADOS do ano com lançamentos
//          + média desses meses × meses do ano ainda não cobertos
// "Não cobertos" = os 12 meses do ano menos os que já entraram na conta: o
// mês atual, os que faltam até dezembro e também meses passados sem nenhum
// lançamento (que você não preencheu — não são "poupança zero").
// Precisa de ≥ 3 meses fechados no ano.
//
// Impacto (R$ por mês): quanto a média mensal deste ano se desvia da média
// dos meses fechados do ano anterior (até 12, mínimo 3). Sem esse histórico,
// o impacto é 0 (a regra só informa).
import { totaisPorMes } from '../../metrics/totais';
import { frase, mesesFechados, R } from '../apoio';
import type { Regra } from '../tipos';

export const projecaoFimDoAno: Regra = (ctx) => {
  const ano = ctx.hoje.slice(0, 4);
  const fechados = mesesFechados(ctx);
  const meses = fechados.filter((m) => m.startsWith(ano));
  if (meses.length < 3) return null;
  const anteriores = fechados.filter((m) => m < `${ano}-01`).slice(-12);
  const porMes = totaisPorMes(ctx.base, [...anteriores, ...meses]);
  const soma = (lista: string[]) => lista.reduce((s, m) => s + porMes.get(m)!.poupanca, 0);

  const acumulado = soma(meses);
  const mediaMensal = acumulado / meses.length;
  const naoCobertos = 12 - meses.length;
  const projecao = Math.round(acumulado + mediaMensal * naoCobertos);
  const mesAtual = Number(ctx.hoje.slice(5, 7));
  const vazios = mesAtual - 1 - meses.length; // meses passados do ano sem lançamentos

  const mediaAnterior = anteriores.length >= 3 ? soma(anteriores) / anteriores.length : null;
  const texto = frase`Mantendo a média de ${R(mediaMensal)} por mês, você termina ${ano} com ${R(projecao)} de poupança (receita − gastos). Até agora: ${R(acumulado)} em ${meses.length} meses fechados.`;
  if (vazios > 0) texto.push(` ${vazios} mês(es) deste ano sem lançamentos também foram estimados pela média.`);
  if (mediaAnterior !== null) {
    texto.push(...frase` No ano anterior, a média foi ${R(mediaAnterior)} por mês.`);
  }
  return {
    id: 'projecaoFimDoAno',
    titulo: `Projeção para o fim de ${ano}`,
    destaque: frase`${R(projecao)}`,
    texto,
    severidade: projecao >= 0 ? 'positivo' : 'alerta',
    impacto: mediaAnterior === null ? 0 : Math.round(mediaMensal - mediaAnterior),
  };
};
