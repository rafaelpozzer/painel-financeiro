// Lançamentos de gasto do período muito acima do normal da sua categoria.
//
// Como decidimos o que é "normal" (estatística robusta):
// - A base de comparação de um lançamento são os OUTROS lançamentos da mesma
//   categoria (o próprio lançamento fica de fora, senão um valor enorme
//   "puxa" a média para cima e se esconde). Só valores positivos; estornos
//   ficam de fora. Precisa de ≥ 8 lançamentos na base.
// - Trabalhamos com o LOGARITMO dos valores: gastos costumam ser
//   "assimétricos" (muitos pequenos, poucos grandes, como no supermercado),
//   e no log essa assimetria some.
// - Valor típico = MEDIANA; espalhamento = MAD × 1,4826 (desvio absoluto
//   mediano), que não é afetado por um único valor extremo.
// - Fora do padrão: log(valor) > mediana + 3,5 × espalhamento. O
//   espalhamento tem um mínimo (0,35 no log), para categorias de valor quase
//   fixo (ex.: academia todo mês) não acusarem uma consulta um pouco maior:
//   na prática, precisa passar de ~3,4× o valor típico.
// Impacto = valor − valor típico (é um gasto isolado, não um valor por mês).
import type { Chave, Lancamento } from '../../data/tipos';
import { nomeDaCategoria } from '../../metrics/categorias';
import { desvioAbsolutoMediano, mediana } from '../../metrics/estatistica';
import { lancamentosDoPeriodo } from '../../metrics/totais';
import { diaMes, frase, GASTOS, N, R } from '../apoio';
import type { Regra } from '../tipos';

export const AMOSTRAS_MINIMAS = 8;
export const LIMITE_Z_ROBUSTO = 3.5;
export const ESPALHAMENTO_MINIMO = 0.35;

/** true se o lançamento entra na análise (gasto positivo com categoria). */
function analisavel(l: Lancamento): boolean {
  return GASTOS.includes(l.classificacao) && l.categoriaChave !== null && l.valorCentavos > 0;
}

/**
 * Limite "fora do padrão" (em centavos) a partir dos valores de comparação,
 * ou null se houver poucos valores. Exportada para os testes.
 */
export function limiteRobusto(valores: readonly number[]): { tipico: number; limite: number } | null {
  if (valores.length < AMOSTRAS_MINIMAS) return null;
  const logs = valores.map((v) => Math.log(v));
  const m = mediana(logs)!;
  const espalhamento = Math.max(1.4826 * desvioAbsolutoMediano(logs)!, ESPALHAMENTO_MINIMO);
  return { tipico: Math.exp(m), limite: Math.exp(m + LIMITE_Z_ROBUSTO * espalhamento) };
}

export const lancamentosAnomalos: Regra = ({ base, periodo }) => {
  // Lançamentos analisáveis de cada categoria (histórico inteiro).
  const porCategoria = new Map<Chave, Lancamento[]>();
  for (const l of base.lancamentos) {
    if (!analisavel(l)) continue;
    porCategoria.set(l.categoriaChave!, [...(porCategoria.get(l.categoriaChave!) ?? []), l]);
  }

  const anomalos: { l: Lancamento; tipico: number; limite: number }[] = [];
  for (const l of lancamentosDoPeriodo(base, periodo)) {
    if (!analisavel(l)) continue;
    // "Deixa um de fora": compara com todos os OUTROS da categoria.
    const outros = porCategoria.get(l.categoriaChave!)!.filter((x) => x.id !== l.id).map((x) => x.valorCentavos);
    const lim = limiteRobusto(outros);
    if (lim && l.valorCentavos > lim.limite) anomalos.push({ l, ...lim });
  }
  anomalos.sort((a, b) => b.l.valorCentavos - b.tipico - (a.l.valorCentavos - a.tipico));
  const [maior] = anomalos;
  if (!maior) return null;

  const { l } = maior;
  const nome = nomeDaCategoria(base, l.categoriaChave!);
  const texto = frase`Em ${diaMes(l.data)}: ${R(l.valorCentavos)} em ${nome}${l.observacao ? ` (${l.observacao})` : ''}, ${N(l.valorCentavos / maior.tipico, 1)}× o valor típico dessa categoria (${R(maior.tipico)}).`;
  if (anomalos.length > 1) texto.push(` Há mais ${anomalos.length - 1} lançamento(s) fora do padrão no período.`);
  return {
    id: 'lancamentosAnomalos',
    titulo: anomalos.length > 1 ? `${anomalos.length} gastos fora do padrão` : 'Gasto fora do padrão',
    destaque: frase`${R(l.valorCentavos)}`,
    texto,
    severidade: 'atencao',
    impacto: l.valorCentavos - Math.round(maior.tipico),
    filtro: { periodo, categorias: [l.categoriaChave!], valorMin: Math.floor(maior.limite) },
  };
};
