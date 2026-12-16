// Gastos do mês em foco × o mesmo mês do ano passado (mês em andamento é
// comparado com os mesmos dias).
// Só compara se o intervalo do ano passado é confiável:
// - tem pelo menos 1 lançamento dentro dele; e
// - começa no dia do PRIMEIRO lançamento da base ou depois (se a planilha
//   começou no meio daquele mês, ele está incompleto e a comparação engana).
// Impacto = diferença em R$ (um mês).
import { mesDe } from '../../data/datas';
import { variacao } from '../../metrics/comparacao';
import { periodoDeComparacao, periodoDeMeses, rotuloMesLongo, type Periodo } from '../../metrics/periodo';
import { lancamentosDoPeriodo, totaisDe } from '../../metrics/totais';
import { frase, GASTOS, maiuscula, mesFoco, P, R } from '../apoio';
import type { Regra } from '../tipos';

export const mesmoMesAnoPassado: Regra = (ctx) => {
  const { base, hoje } = ctx;
  if (base.lancamentos.length === 0) return null;
  const mes = mesFoco(ctx);
  const emAndamento = mes === mesDe(hoje);
  const atual: Periodo = emAndamento ? { inicio: `${mes}-01`, fim: hoje } : periodoDeMeses(mes, mes);
  const antes = periodoDeComparacao(atual, 'ano-passado')!;

  const primeiraData = base.lancamentos.reduce((min, l) => (l.data < min ? l.data : min), base.lancamentos[0]!.data);
  const doAnoPassado = lancamentosDoPeriodo(base, antes);
  if (doAnoPassado.length === 0 || antes.inicio < primeiraData) return null;

  const v = variacao(totaisDe(lancamentosDoPeriodo(base, atual)).gastos, totaisDe(doAnoPassado).gastos);
  if (v.atual === 0 && v.anterior === 0) return null;
  const subiu = v.delta > 0;
  const mesAnterior = mesDe(antes.inicio);
  return {
    id: 'mesmoMesAnoPassado',
    titulo: `${maiuscula(rotuloMesLongo(mes))} × um ano atrás`,
    destaque: v.pct === null ? undefined : frase`${subiu ? '+' : '−'}${P(Math.abs(v.pct))}`,
    texto: frase`Você gastou ${R(v.atual)}${emAndamento ? ' até hoje' : ''}, contra ${R(v.anterior)} em ${rotuloMesLongo(mesAnterior)}${emAndamento ? ' nos mesmos dias' : ''}: ${R(Math.abs(v.delta))} ${subiu ? 'a mais' : 'a menos'}.`,
    severidade: subiu ? 'atencao' : 'positivo',
    impacto: v.delta,
    filtro: { periodo: atual, classificacoes: GASTOS },
  };
};
