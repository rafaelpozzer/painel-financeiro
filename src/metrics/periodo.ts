// =============================================================================
// Períodos: o seletor global do app ("este mês", "últimos 6 meses"...) e o
// período de comparação ("vs. período anterior" / "vs. ano passado").
//
// Um período é um intervalo de DATAS (inclusive), não só de meses. Assim o
// mês corrente, ainda incompleto, é comparado com os MESMOS DIAS do período
// de comparação (ex.: 01–16/dez × 01–16/nov), como decidido na Fase 0.
//
// Seleção livre de meses: o período pode ser um CONJUNTO de meses que não
// são vizinhos (ex.: jan/25, mar/25 e dez/26). Nesse caso `meses` lista os
// meses escolhidos e inicio/fim são só os limites. Use sempre
// dentroDoPeriodo() e mesesDoPeriodo(), que respeitam essa lista.
// =============================================================================

import { diasNoMes, isoDe, mesDe, somarMeses } from '../data/datas';

export interface Periodo {
  inicio: string; // "AAAA-MM-DD"
  fim: string;    // "AAAA-MM-DD" (inclusive)
  /** Só quando os meses escolhidos NÃO são vizinhos: a lista deles, em ordem. */
  meses?: readonly string[];
}

export type AtalhoPeriodo =
  | 'este-mes'
  | 'mes-passado'
  | 'ultimos-3'
  | 'ultimos-6'
  | 'ultimos-12'
  | 'este-ano'
  | 'ano-passado'
  | 'tudo'
  | 'selecao'
  | 'personalizado'; // antigo ("de mês X a mês Y"): continua aceito

export type ModoComparacao = 'anterior' | 'ano-passado' | 'nenhuma';

export const NOMES_ATALHOS: Record<AtalhoPeriodo, string> = {
  'este-mes': 'Este mês',
  'mes-passado': 'Mês passado',
  'ultimos-3': 'Últimos 3 meses',
  'ultimos-6': 'Últimos 6 meses',
  'ultimos-12': 'Últimos 12 meses',
  'este-ano': 'Este ano',
  'ano-passado': 'Ano passado',
  tudo: 'Tudo (visão geral)',
  selecao: 'Meses escolhidos',
  personalizado: 'Personalizado',
};

const primeiroDia = (mes: string) => `${mes}-01`;
const ultimoDia = (mes: string) => `${mes}-${String(diasNoMes(mes)).padStart(2, '0')}`;

/** Período que cobre os meses de `mesInicio` a `mesFim` inteiros. */
export function periodoDeMeses(mesInicio: string, mesFim: string): Periodo {
  return { inicio: primeiroDia(mesInicio), fim: ultimoDia(mesFim) };
}

/**
 * Transforma um atalho em período. Períodos que chegam ao mês atual terminam
 * HOJE (o resto do mês ainda não aconteceu).
 * "Últimos N meses" inclui o mês atual: N meses terminando hoje.
 *
 * @param hoje data de hoje "AAAA-MM-DD"
 * @param personalizado meses escolhidos quando atalho = "personalizado"
 * @param extras primeiro mês com dados (para "tudo") e meses marcados (para "selecao")
 */
export function periodoDoAtalho(
  atalho: AtalhoPeriodo,
  hoje: string,
  personalizado?: { mesInicio: string; mesFim: string },
  extras: { primeiroMes?: string; mesesEscolhidos?: readonly string[] } = {},
): Periodo {
  const mesAtual = mesDe(hoje);
  const ano = Number(hoje.slice(0, 4));
  switch (atalho) {
    case 'este-mes':
      return { inicio: primeiroDia(mesAtual), fim: hoje };
    case 'mes-passado':
      return periodoDeMeses(somarMeses(mesAtual, -1), somarMeses(mesAtual, -1));
    case 'ultimos-3':
    case 'ultimos-6':
    case 'ultimos-12': {
      const n = Number(atalho.split('-')[1]);
      return { inicio: primeiroDia(somarMeses(mesAtual, -(n - 1))), fim: hoje };
    }
    case 'este-ano':
      return { inicio: isoDe(ano, 1, 1), fim: hoje };
    case 'ano-passado':
      return { inicio: isoDe(ano - 1, 1, 1), fim: isoDe(ano - 1, 12, 31) };
    case 'tudo': {
      const primeiro = extras.primeiroMes && extras.primeiroMes < mesAtual ? extras.primeiroMes : mesAtual;
      return { inicio: primeiroDia(primeiro), fim: hoje };
    }
    case 'selecao': {
      if (!extras.mesesEscolhidos?.length) throw new Error('Nenhum mês escolhido.');
      return periodoDeSelecao(extras.mesesEscolhidos, hoje);
    }
    case 'personalizado': {
      if (!personalizado) throw new Error('Período personalizado sem meses.');
      const [a, b] = [personalizado.mesInicio, personalizado.mesFim].sort();
      const p = periodoDeMeses(a!, b!);
      return p.fim > hoje && p.inicio <= hoje ? { ...p, fim: hoje } : p;
    }
  }
}

/**
 * Período a partir de meses marcados um a um. Meses vizinhos viram um
 * intervalo normal; senão, o período guarda a lista em `meses`.
 * O mês atual termina HOJE; meses futuros são ignorados.
 */
export function periodoDeSelecao(meses: readonly string[], hoje: string): Periodo {
  const mesAtual = mesDe(hoje);
  const lista = [...new Set(meses)].filter((m) => /^\d{4}-\d{2}$/.test(m) && m <= mesAtual).sort();
  if (lista.length === 0) throw new Error('Nenhum mês escolhido.');
  const primeiro = lista[0]!;
  const ultimo = lista[lista.length - 1]!;
  const fim = ultimo === mesAtual ? hoje : ultimoDia(ultimo);
  const vizinhos = lista.every((m, i) => i === 0 || somarMeses(lista[i - 1]!, 1) === m);
  return vizinhos ? { inicio: primeiroDia(primeiro), fim } : { inicio: primeiroDia(primeiro), fim, meses: lista };
}

/** Desloca uma data em n meses, mantendo o dia (limitado ao fim do mês). */
export function deslocarData(iso: string, n: number): string {
  const mes = somarMeses(mesDe(iso), n);
  const dia = Math.min(Number(iso.slice(8, 10)), diasNoMes(mes));
  return `${mes}-${String(dia).padStart(2, '0')}`;
}

/** true se a data é o último dia do seu mês. */
function ehFimDeMes(iso: string): boolean {
  return Number(iso.slice(8, 10)) === diasNoMes(mesDe(iso));
}

/** Quantos meses de calendário o período toca. */
export function quantidadeDeMeses(p: Periodo): number {
  const [a1, m1] = p.inicio.split('-').map(Number);
  const [a2, m2] = p.fim.split('-').map(Number);
  return (a2! - a1!) * 12 + (m2! - m1!) + 1;
}

/**
 * Período de comparação:
 * - "anterior": o mesmo número de meses imediatamente antes;
 * - "ano-passado": o mesmo intervalo, 12 meses antes.
 * Mês fechado continua fechado (30/nov → 31/out); mês parcial compara os
 * mesmos dias (16/dez → 16/nov).
 */
export function periodoDeComparacao(p: Periodo, modo: ModoComparacao): Periodo | null {
  if (modo === 'nenhuma') return null;
  const n = modo === 'anterior' ? quantidadeDeMeses(p) : 12;
  const fim = ehFimDeMes(p.fim) ? ultimoDia(somarMeses(mesDe(p.fim), -n)) : deslocarData(p.fim, -n);
  const comparacao: Periodo = { inicio: deslocarData(p.inicio, -n), fim };
  // Seleção livre: cada mês escolhido é comparado com o mesmo mês deslocado.
  if (p.meses) comparacao.meses = p.meses.map((m) => somarMeses(m, -n));
  return comparacao;
}

/** Lista dos meses ("AAAA-MM") que o período toca, em ordem. */
export function mesesDoPeriodo(p: Periodo): string[] {
  if (p.meses) return [...p.meses];
  const n = quantidadeDeMeses(p);
  return Array.from({ length: n }, (_, i) => somarMeses(mesDe(p.inicio), i));
}

export function dentroDoPeriodo(data: string, p: Periodo): boolean {
  if (data < p.inicio || data > p.fim) return false;
  return !p.meses || p.meses.includes(data.slice(0, 7));
}

/** true se o período termina antes do fim do seu último mês (mês em andamento). */
export function periodoParcial(p: Periodo): boolean {
  return !ehFimDeMes(p.fim);
}

const NOMES_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const NOMES_MESES_LONGOS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** "2026-03" → "mar/26" */
export function rotuloMesCurto(mes: string): string {
  return `${NOMES_MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`;
}

/** "2026-03" → "março de 2026" */
export function rotuloMesLongo(mes: string): string {
  return `${NOMES_MESES_LONGOS[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
}

/** Descrição curta do período: "mar/26", "jan/26 – mar/26" ou "01/12 a 16/12/26". */
export function descreverPeriodo(p: Periodo): string {
  const [mi, mf] = [mesDe(p.inicio), mesDe(p.fim)];
  if (p.meses) {
    if (p.meses.length <= 3) return p.meses.map(rotuloMesCurto).join(', ');
    return `${p.meses.length} meses entre ${rotuloMesCurto(mi)} e ${rotuloMesCurto(mf)}`;
  }
  if (mi === mf && p.inicio.endsWith('-01') && !periodoParcial(p)) return rotuloMesCurto(mi);
  if (mi === mf) {
    const d = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    return `${d(p.inicio)} a ${d(p.fim)}/${p.fim.slice(2, 4)}`;
  }
  return `${rotuloMesCurto(mi)} – ${rotuloMesCurto(mf)}`;
}
