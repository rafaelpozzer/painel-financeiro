// =============================================================================
// Receitas: fontes, evolução mensal e salário × renda extra.
//
// "Salário" é a categoria de receita chamada "Salário" (como na aba Mensal:
// Receita total = Salário + Outros (Renda)). Todo o resto é renda extra.
// Se você renomear a categoria Salário, a de MAIOR valor no histórico passa
// a ser considerada a principal.
// =============================================================================

import { chaveDe } from '../data/texto';
import type { Chave } from '../data/tipos';
import { razao } from './comparacao';
import { tendenciaLinear } from './estatistica';
import { totaisPorMes, type Base, type Totais } from './totais';

/** Categorias de receita, na ordem da planilha. */
export function categoriasDeReceita(base: Base) {
  return base.categorias.filter((c) => c.classificacao === 'Receita');
}

/** Chave da categoria considerada "salário" (renda principal). */
export function chaveDoSalario(base: Base): Chave | null {
  const receitas = categoriasDeReceita(base);
  const salario = receitas.find((c) => c.chave === chaveDe('Salário'));
  if (salario) return salario.chave;
  // Sem "Salário": a categoria de receita com maior total no histórico.
  const totais = new Map<Chave, number>();
  for (const l of base.lancamentos) {
    if (l.classificacao === 'Receita' && l.categoriaChave) {
      totais.set(l.categoriaChave, (totais.get(l.categoriaChave) ?? 0) + l.valorCentavos);
    }
  }
  return [...totais.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? receitas[0]?.chave ?? null;
}

export interface ResumoReceitas {
  total: number;
  salario: number;
  extra: number;
  /** Renda extra ÷ receita total. */
  participacaoExtra: number | null;
  porFonte: { chave: Chave; nome: string; valor: number; participacao: number | null }[];
}

export function resumoReceitas(base: Base, t: Totais): ResumoReceitas {
  const kSalario = chaveDoSalario(base);
  const salario = kSalario ? t.porCategoria[kSalario] ?? 0 : 0;
  const porFonte = categoriasDeReceita(base)
    .map((c) => ({ chave: c.chave, nome: c.nome, valor: t.porCategoria[c.chave] ?? 0 }))
    .filter((f) => f.valor !== 0)
    .map((f) => ({ ...f, participacao: razao(f.valor, t.receita) }))
    .sort((a, b) => b.valor - a.valor);
  return {
    total: t.receita,
    salario,
    extra: t.receita - salario,
    participacaoExtra: razao(t.receita - salario, t.receita),
    porFonte,
  };
}

export interface MesReceitas {
  mes: string;
  /** chave da categoria de receita → valor no mês */
  porFonte: Record<Chave, number>;
  total: number;
  extra: number;
}

/** Evolução mensal das receitas por fonte (barras empilhadas). */
export function receitasPorMes(base: Base, meses: readonly string[]): MesReceitas[] {
  const kSalario = chaveDoSalario(base);
  const fontes = categoriasDeReceita(base).map((c) => c.chave);
  const porMes = totaisPorMes(base, meses);
  return meses.map((mes) => {
    const t = porMes.get(mes)!;
    const porFonte = Object.fromEntries(fontes.map((k) => [k, t.porCategoria[k] ?? 0]));
    const salario = kSalario ? t.porCategoria[kSalario] ?? 0 : 0;
    return { mes, porFonte, total: t.receita, extra: t.receita - salario };
  });
}

/**
 * Tendência da renda extra: inclinação da reta (centavos por mês) ajustada
 * aos valores mensais. Positiva = renda extra crescendo.
 */
export function tendenciaRendaExtra(base: Base, meses: readonly string[]): number | null {
  if (meses.length < 3) return null;
  return tendenciaLinear(receitasPorMes(base, meses).map((m) => m.extra))?.inclinacao ?? null;
}
