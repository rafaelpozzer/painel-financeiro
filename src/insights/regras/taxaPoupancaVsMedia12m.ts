// Taxa de poupança do período × a dos 12 meses (com lançamentos) anteriores.
//
// - A taxa do histórico é a AGREGADA: Σ poupança ÷ Σ receita dos meses, e
//   não a média das taxas mensais (um mês com receita pequena distorceria a
//   média). Precisa de ≥ 3 meses de histórico e receita > 0 dos dois lados.
// - Mês em andamento: se o período é SÓ o mês atual (ex.: 01 a 16/12),
//   comparamos com os MESMOS DIAS (1 a 16) dos meses anteriores. Escolhemos
//   isso em vez de "só avisar depois do dia 20" porque funciona o mês todo e
//   é justo com quem recebe e paga contas em dias fixos (salário no dia 5,
//   aluguel no dia 10...).
// - Se o período tem vários meses e o último ainda está em andamento, o mês
//   incompleto fica de fora da conta (avisamos no texto).
// Impacto = Δ taxa × receita, por mês avaliado.
import type { Lancamento } from '../../data/tipos';
import { diaDeCorte, mesesCompletosDoPeriodo, soMesIncompleto, terminaEmMesIncompleto } from '../../metrics/mesParcial';
import { mesesDoPeriodo } from '../../metrics/periodo';
import { lancamentosDoPeriodo, mesesComDados, totaisDe } from '../../metrics/totais';
import { frase, P, PP, R } from '../apoio';
import type { Regra } from '../tipos';

export const MESES_HISTORICO_POUPANCA = 12;

export const taxaPoupancaVsMedia12m: Regra = ({ base, periodo, hoje }) => {
  const soParcial = soMesIncompleto(periodo, hoje);
  const dia = soParcial ? diaDeCorte(periodo, hoje) : null;

  // 1) Lançamentos avaliados (sem o mês incompleto, quando há outros meses).
  let avaliados: Lancamento[] = lancamentosDoPeriodo(base, periodo);
  let mesesAvaliados = mesesDoPeriodo(periodo);
  const semMesAtual = !soParcial && terminaEmMesIncompleto(periodo, hoje);
  if (semMesAtual) {
    mesesAvaliados = mesesCompletosDoPeriodo(periodo, hoje);
    const completos = new Set(mesesAvaliados);
    avaliados = avaliados.filter((l) => completos.has(l.mes));
  }
  if (mesesAvaliados.length === 0) return null;
  const t = totaisDe(avaliados);
  if (t.receita <= 0) return null;
  const taxa = t.poupanca / t.receita;

  // 2) Histórico: até 12 meses com lançamentos antes do 1º mês do período.
  const historico = mesesComDados(base).filter((m) => m < mesesAvaliados[0]!).slice(-MESES_HISTORICO_POUPANCA);
  if (historico.length < 3) return null;
  const doHistorico = new Set(historico);
  const h = totaisDe(
    base.lancamentos.filter((l) => doHistorico.has(l.mes) && (dia === null || Number(l.data.slice(8, 10)) <= dia)),
  );
  if (h.receita <= 0) return null;
  const mediaTaxa = h.poupanca / h.receita;

  const delta = taxa - mediaTaxa;
  // Quanto a mais/menos foi guardado, por mês avaliado.
  const impacto = Math.round((delta * t.receita) / mesesAvaliados.length);
  const acima = delta >= 0;
  const texto = soParcial
    ? frase`Até o dia ${dia!}, sua taxa de poupança no mês é ${P(taxa)}, ${PP(delta)} em relação aos mesmos dias dos ${historico.length} meses anteriores (${P(mediaTaxa)}). Na prática, ${R(Math.abs(impacto))} ${acima ? 'a mais' : 'a menos'} guardados até agora.`
    : frase`Sua taxa de poupança no período foi ${P(taxa)}, ${PP(delta)} em relação aos ${historico.length} meses anteriores (${P(mediaTaxa)}). Na prática, ${R(Math.abs(impacto))} ${acima ? 'a mais' : 'a menos'} guardados por mês.`;
  if (semMesAtual) texto.push(' O mês em andamento ficou de fora da conta, porque ainda não terminou.');
  return {
    id: 'taxaPoupancaVsMedia12m',
    titulo: acima ? 'Poupando acima da sua média' : 'Poupando abaixo da sua média',
    destaque: frase`${P(taxa)} da receita`,
    texto,
    severidade: acima ? 'positivo' : delta < -0.05 ? 'alerta' : 'atencao',
    impacto,
  };
};
