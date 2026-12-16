// Taxa de poupança do período × média dos 12 meses anteriores a ele.
// Precisa de ≥ 3 meses de histórico antes do período.
import { mesDe } from '../../data/datas';
import { media } from '../../metrics/estatistica';
import { mesesComDados, totaisDoPeriodo, totaisPorMes } from '../../metrics/totais';
import { frase, P, PP, R } from '../apoio';
import type { Regra } from '../tipos';

export const taxaPoupancaVsMedia12m: Regra = ({ base, periodo }) => {
  const t = totaisDoPeriodo(base, periodo);
  if (t.taxaPoupanca === null) return null;
  const historico = mesesComDados(base).filter((m) => m < mesDe(periodo.inicio)).slice(-12);
  if (historico.length < 3) return null;
  const porMes = totaisPorMes(base, historico);
  const taxas = historico.map((m) => porMes.get(m)!.taxaPoupanca).filter((x): x is number => x !== null);
  const mediaTaxa = media(taxas);
  if (mediaTaxa === null) return null;

  const delta = t.taxaPoupanca - mediaTaxa;
  const impacto = Math.round(delta * t.receita); // quanto a mais/menos foi guardado
  const acima = delta >= 0;
  return {
    id: 'taxaPoupancaVsMedia12m',
    titulo: acima ? 'Poupando acima da sua média' : 'Poupando abaixo da sua média',
    destaque: frase`${P(t.taxaPoupanca)} da receita`,
    texto: frase`Sua taxa de poupança no período foi ${P(t.taxaPoupanca)}, ${PP(delta)} em relação à média dos ${historico.length} meses anteriores (${P(mediaTaxa)}). Na prática, ${R(Math.abs(impacto))} ${acima ? 'a mais' : 'a menos'} guardados.`,
    severidade: acima ? 'positivo' : delta < -0.05 ? 'alerta' : 'atencao',
    impacto,
  };
};
