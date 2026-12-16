// Gastos do mês em foco × o mesmo mês do ano passado (mês em andamento é
// comparado com os mesmos dias). Precisa de dados no mês do ano passado.
import { mesDe, somarMeses } from '../../data/datas';
import { variacao } from '../../metrics/comparacao';
import { periodoDeComparacao, periodoDeMeses, rotuloMesLongo, type Periodo } from '../../metrics/periodo';
import { mesesComDados, totaisDoPeriodo } from '../../metrics/totais';
import { frase, GASTOS, mesFoco, P, R } from '../apoio';
import type { Regra } from '../tipos';

export const mesmoMesAnoPassado: Regra = (ctx) => {
  const { base, hoje } = ctx;
  const mes = mesFoco(ctx);
  const mesAnterior = somarMeses(mes, -12);
  if (!mesesComDados(base).includes(mesAnterior)) return null;

  const emAndamento = mes === mesDe(hoje);
  const atual: Periodo = emAndamento ? { inicio: `${mes}-01`, fim: hoje } : periodoDeMeses(mes, mes);
  const antes = periodoDeComparacao(atual, 'ano-passado')!;
  const v = variacao(totaisDoPeriodo(base, atual).gastos, totaisDoPeriodo(base, antes).gastos);
  if (v.atual === 0 && v.anterior === 0) return null;
  const subiu = v.delta > 0;
  const nome = rotuloMesLongo(mes);
  return {
    id: 'mesmoMesAnoPassado',
    titulo: `${nome[0]!.toUpperCase()}${nome.slice(1)} × um ano atrás`,
    destaque: v.pct === null ? undefined : frase`${subiu ? '+' : '−'}${P(Math.abs(v.pct))}`,
    texto: frase`Você gastou ${R(v.atual)}${emAndamento ? ' até hoje' : ''}, contra ${R(v.anterior)} em ${rotuloMesLongo(mesAnterior)}${emAndamento ? ' nos mesmos dias' : ''}: ${R(Math.abs(v.delta))} ${subiu ? 'a mais' : 'a menos'}.`,
    severidade: subiu ? 'atencao' : 'positivo',
    impacto: v.delta,
    filtro: { periodo: atual, classificacoes: GASTOS },
  };
};
