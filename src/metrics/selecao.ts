// =============================================================================
// Seleção de meses com caixinhas: "Todos", uma por ano e uma por mês.
// Funções puras usadas pelo seletor de período (src/ui/componentes/Cabecalho).
// =============================================================================

import { mesDe, somarMeses } from '../data/datas';
import type { Base } from './totais';

/** Meses que dá para escolher: do primeiro mês com dados até o mês de hoje. */
export function mesesDisponiveis(base: Base, hoje: string): string[] {
  const mesAtual = mesDe(hoje);
  const comDados = [
    ...base.lancamentos.map((l) => l.mes),
    ...base.patrimonio.filter((s) => s.riquezaCentavos !== null).map((s) => s.mes),
  ].filter((m) => m <= mesAtual);
  const primeiro = comDados.length ? comDados.reduce((a, b) => (a < b ? a : b)) : mesAtual;
  const lista: string[] = [];
  for (let m = primeiro; m <= mesAtual; m = somarMeses(m, 1)) lista.push(m);
  return lista;
}

/** Os meses disponíveis agrupados por ano (do mais recente para o mais antigo). */
export function mesesPorAno(disponiveis: readonly string[]): { ano: string; meses: string[] }[] {
  const anos = new Map<string, string[]>();
  for (const m of disponiveis) anos.set(m.slice(0, 4), [...(anos.get(m.slice(0, 4)) ?? []), m]);
  return [...anos.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([ano, meses]) => ({ ano, meses }));
}

export type EstadoCaixa = 'todos' | 'alguns' | 'nenhum';

/** Estado de uma caixinha de grupo (ano ou "Todos") a partir dos meses marcados. */
export function estadoDoGrupo(grupo: readonly string[], marcados: readonly string[]): EstadoCaixa {
  const n = grupo.filter((m) => marcados.includes(m)).length;
  return n === 0 ? 'nenhum' : n === grupo.length ? 'todos' : 'alguns';
}

/**
 * Toca na caixinha de um grupo: se ele está todo marcado, desmarca o grupo;
 * senão, marca o grupo inteiro. Devolve a nova lista, em ordem.
 */
export function alternarGrupo(grupo: readonly string[], marcados: readonly string[]): string[] {
  const conjunto = new Set(marcados);
  if (estadoDoGrupo(grupo, marcados) === 'todos') grupo.forEach((m) => conjunto.delete(m));
  else grupo.forEach((m) => conjunto.add(m));
  return [...conjunto].sort();
}

/** Liga/desliga um mês. */
export function alternarMes(mes: string, marcados: readonly string[]): string[] {
  return marcados.includes(mes) ? marcados.filter((m) => m !== mes) : [...marcados, mes].sort();
}

// -----------------------------------------------------------------------------
// Período da tela Patrimônio: por padrão, TODA a história (do primeiro saldo
// lançado até hoje). Também dá para ver um ano, os últimos 12 meses ou seguir
// o período escolhido no topo.
// -----------------------------------------------------------------------------

/** 'tudo' | 'topo' | 'ultimos-12' | um ano "AAAA". */
export type EscolhaPatrimonio = string;

/** Anos que têm saldo de patrimônio preenchido (mais recente primeiro). */
export function anosComPatrimonio(base: Base): string[] {
  const anos = new Set(base.patrimonio.filter((s) => s.riquezaCentavos !== null).map((s) => s.mes.slice(0, 4)));
  return [...anos].sort().reverse();
}

/** Primeiro e último mês mostrados na tela Patrimônio para a escolha feita. */
export function intervaloPatrimonio(
  escolha: EscolhaPatrimonio,
  base: Base,
  hoje: string,
  mesesDoTopo: readonly string[],
): { mesInicio: string; mesFim: string } {
  const mesAtual = mesDe(hoje);
  const comSaldo = base.patrimonio.filter((s) => s.riquezaCentavos !== null && s.mes <= mesAtual).map((s) => s.mes).sort();
  const primeiro = comSaldo[0] ?? mesAtual;
  if (escolha === 'topo' && mesesDoTopo.length) return { mesInicio: mesesDoTopo[0]!, mesFim: mesesDoTopo[mesesDoTopo.length - 1]! };
  if (escolha === 'ultimos-12') return { mesInicio: somarMeses(mesAtual, -11), mesFim: mesAtual };
  if (/^\d{4}$/.test(escolha)) {
    const fim = `${escolha}-12` < mesAtual ? `${escolha}-12` : mesAtual;
    return { mesInicio: `${escolha}-01`, mesFim: fim };
  }
  return { mesInicio: primeiro, mesFim: mesAtual }; // 'tudo'
}
