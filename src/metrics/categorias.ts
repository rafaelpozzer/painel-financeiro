// =============================================================================
// "Para onde vai o dinheiro": distribuição dos gastos por tipo e categoria,
// drill-down (tipo → categorias) e ranking com variação.
// =============================================================================

import { CHAVE_SEM_CATEGORIA, SEM_CATEGORIA } from '../data/normalizar';
import type { Categoria, Chave } from '../data/tipos';
import { razao, variacao, type Variacao } from './comparacao';
import type { Base, Totais } from './totais';

export interface Fatia {
  chave: Chave;
  nome: string;
  valor: number;
  /** Participação no total da distribuição (0–1). */
  participacao: number | null;
}

/** Nome para exibir de uma categoria (ou "Sem categoria"). */
export function nomeDaCategoria(base: Base, chave: Chave): string {
  if (chave === CHAVE_SEM_CATEGORIA) return SEM_CATEGORIA;
  return base.categorias.find((c) => c.chave === chave)?.nome ?? chave;
}

/** Nome para exibir de um tipo de fluxo. */
export function nomeDoTipo(base: Base, tipoChave: Chave): string {
  if (tipoChave === CHAVE_SEM_CATEGORIA) return SEM_CATEGORIA;
  return base.categorias.find((c) => c.tipoChave === tipoChave)?.tipoNome ?? tipoChave;
}

/** Categorias que contam como GASTO (Despesa ou Despesa Futura). */
export function categoriasDeGasto(base: Base): Categoria[] {
  return base.categorias.filter((c) => c.classificacao === 'Despesa' || c.classificacao === 'Despesa Futura');
}

/** Tipos de fluxo que contam como gasto, na ordem da planilha. */
export function tiposDeGasto(base: Base): Chave[] {
  return [...new Set(categoriasDeGasto(base).map((c) => c.tipoChave))];
}

function fatias(itens: { chave: Chave; nome: string; valor: number }[]): Fatia[] {
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return itens
    .filter((i) => i.valor !== 0)
    .map((i) => ({ ...i, participacao: razao(i.valor, total) }))
    .sort((a, b) => b.valor - a.valor);
}

/** Distribuição dos gastos por tipo de fluxo (rosca, nível 1). */
export function distribuicaoPorTipo(base: Base, t: Totais): Fatia[] {
  return fatias(tiposDeGasto(base).map((k) => ({ chave: k, nome: nomeDoTipo(base, k), valor: t.porTipo[k] ?? 0 })));
}

/** Categorias de um tipo (rosca, nível 2 do drill-down). */
export function distribuicaoDoTipo(base: Base, t: Totais, tipoChave: Chave): Fatia[] {
  return fatias(
    base.categorias
      .filter((c) => c.tipoChave === tipoChave)
      .map((c) => ({ chave: c.chave, nome: c.nome, valor: t.porCategoria[c.chave] ?? 0 })),
  );
}

export interface ItemRanking {
  chave: Chave;
  nome: string;
  tipoChave: Chave;
  valor: number;
  participacao: number | null;   // sobre o total de gastos do período
  variacao: Variacao | null;     // null sem período de comparação
}

/**
 * Ranking das categorias de gasto do período, do maior para o menor, com a
 * variação contra o período de comparação. Inclui categorias que só tiveram
 * gasto na comparação (valor 0 agora), para mostrar o que "caiu".
 */
export function rankingCategorias(base: Base, atual: Totais, comparacao: Totais | null): ItemRanking[] {
  return categoriasDeGasto(base)
    .map((c) => {
      const valor = atual.porCategoria[c.chave] ?? 0;
      const antes = comparacao ? comparacao.porCategoria[c.chave] ?? 0 : 0;
      return {
        chave: c.chave,
        nome: c.nome,
        tipoChave: c.tipoChave,
        valor,
        participacao: razao(valor, atual.gastos),
        variacao: comparacao ? variacao(valor, antes) : null,
      };
    })
    .filter((i) => i.valor !== 0 || (i.variacao !== null && i.variacao.anterior !== 0))
    .sort((a, b) => b.valor - a.valor);
}
