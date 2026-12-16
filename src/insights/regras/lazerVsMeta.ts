// Lazer (gastos não essenciais) como % da receita × a meta do Orçamento.
import { nomeDoTipo } from '../../metrics/categorias';
import { TIPOS, totaisDoPeriodo } from '../../metrics/totais';
import { frase, P, PP, R } from '../apoio';
import type { Regra } from '../tipos';

export const lazerVsMeta: Regra = ({ base, periodo }) => {
  const meta = base.orcamento?.percentuais[TIPOS.naoEssenciais];
  if (meta === undefined) return null;
  const t = totaisDoPeriodo(base, periodo);
  if (t.receita <= 0) return null;
  const lazer = t.porTipo[TIPOS.naoEssenciais] ?? 0;
  const participacao = lazer / t.receita;
  const delta = participacao - meta;
  const nome = nomeDoTipo(base, TIPOS.naoEssenciais);
  const acima = delta > 0;
  return {
    id: 'lazerVsMeta',
    titulo: acima ? `${nome} acima da meta` : `${nome} dentro da meta`,
    destaque: frase`${P(participacao)} da receita`,
    texto: acima
      ? frase`Você gastou ${R(lazer)} em ${nome.toLowerCase()}, ${PP(delta)} acima da meta de ${P(meta)} (${R(lazer - meta * t.receita)} a mais).`
      : frase`Você gastou ${R(lazer)} em ${nome.toLowerCase()}, abaixo da meta de ${P(meta)} da receita. Sobraram ${R(meta * t.receita - lazer)}.`,
    severidade: !acima ? 'positivo' : delta > 0.05 ? 'alerta' : 'atencao',
    impacto: Math.round(lazer - meta * t.receita),
    filtro: { periodo, tipos: [TIPOS.naoEssenciais] },
  };
};
