// Lazer (gastos não essenciais) × a meta do Orçamento.
//
// Usa a MESMA base do Orçamento, para nunca contradizer orcamentoEstourado:
//   meta do período = renda real (renda prevista − dívidas) × % do Lazer
//                     × número de meses avaliados.
// O mês em andamento fica de fora: quem cuida dele são as regras do
// orçamento (orcamentoEstourado / faltaParaEstourar), que já avaliam o Lazer
// do mês atual. Se o período é só o mês atual, esta regra não diz nada.
// Impacto = diferença para a meta, por mês avaliado.
import { nomeDoTipo } from '../../metrics/categorias';
import { mesesCompletosDoPeriodo } from '../../metrics/mesParcial';
import { rendaReal } from '../../metrics/orcamento';
import { lancamentosDoPeriodo, TIPOS } from '../../metrics/totais';
import { frase, P, R } from '../apoio';
import type { Regra } from '../tipos';

export const lazerVsMeta: Regra = ({ base, periodo, hoje }) => {
  const orc = base.orcamento;
  const meta = orc?.percentuais[TIPOS.naoEssenciais];
  if (!orc || meta === undefined) return null;
  const renda = rendaReal(orc);
  if (renda <= 0) return null;

  const meses = mesesCompletosDoPeriodo(periodo, hoje);
  if (meses.length === 0) return null; // só o mês atual: as regras do orçamento cuidam dele
  const doPeriodo = new Set(meses);
  const lazer = lancamentosDoPeriodo(base, periodo)
    .filter((l) => doPeriodo.has(l.mes) && l.tipoChave === TIPOS.naoEssenciais)
    .reduce((s, l) => s + l.valorCentavos, 0);

  const planejado = Math.round(renda * meta * meses.length);
  const diferenca = lazer - planejado; // > 0 = acima da meta
  const nome = nomeDoTipo(base, TIPOS.naoEssenciais);
  const acima = diferenca > 0;
  const usado = planejado > 0 ? lazer / planejado : null;
  const sufixo = meses.length > 1 ? ` (${meses.length} meses × ${Math.round(meta * 100)}% da renda real)` : ` (${Math.round(meta * 100)}% da renda real)`;
  return {
    id: 'lazerVsMeta',
    titulo: acima ? `${nome} acima da meta` : `${nome} dentro da meta`,
    destaque: usado === null ? frase`${R(lazer)}` : frase`${P(usado)} da meta`,
    texto: acima
      ? frase`Você gastou ${R(lazer)} em ${nome.toLowerCase()}, ${R(diferenca)} acima da meta de ${R(planejado)}${sufixo}.`
      : frase`Você gastou ${R(lazer)} em ${nome.toLowerCase()}, dentro da meta de ${R(planejado)}${sufixo}. Sobraram ${R(-diferenca)}.`,
    // Mais de 50% acima da meta = alerta (como "estourado" com folga).
    severidade: !acima ? 'positivo' : usado !== null && usado > 1.5 ? 'alerta' : 'atencao',
    impacto: Math.round(diferenca / meses.length),
    filtro: { periodo, tipos: [TIPOS.naoEssenciais] },
  };
};
