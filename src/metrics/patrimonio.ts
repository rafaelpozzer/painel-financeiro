// =============================================================================
// Patrimônio & Investimentos.
//
// - Riqueza = Σ contas em R$ + dólares × cotação da linha (calculada na
//   importação; null = "sem dado", não é zero).
// - Variação = Riqueza do mês − Riqueza do último mês COM dado.
// - Rendimento estimado = Variação − Poupança (Receita − Gastos) dos meses do
//   intervalo (decisão da Fase 0). Aportes são só dinheiro mudando de conta
//   dentro do patrimônio, por isso não são descontados de novo.
// - Meses de reserva = Riqueza atual ÷ gasto médio mensal.
// - Rendimento estimado = null ("sem dado") quando o intervalo entre dois
//   saldos tem um mês SEM NENHUM LANÇAMENTO: sem os lançamentos daquele mês
//   não sabemos a poupança, e a variação inteira apareceria como
//   "rendimento". Os resumos somam só os intervalos com dado e avisam
//   (rendimentoIncompleto).
// - Dólar sem cotação: a importação (src/data/normalizar.ts) já deixa a
//   riqueza do mês como null quando as contas em R$ estão vazias. Se há
//   saldo em R$ mas o saldo em dólar está sem cotação, a regra da planilha
//   continua valendo (o dólar conta como zero), mas o mês é SINALIZADO
//   (usdSemCotacao) para a tela avisar que a riqueza está subestimada.
// =============================================================================

import { mesDe, somarMeses } from '../data/datas';
import type { Chave, SnapshotPatrimonio } from '../data/tipos';
import { razao } from './comparacao';
import { media } from './estatistica';
import { mesesComDados, totaisPorMes, type Base } from './totais';

export interface PontoPatrimonio {
  mes: string;
  riqueza: number | null;
  /** Saldo de cada conta em R$ (dólar já convertido pela cotação da linha). */
  porConta: Record<Chave, number | null>;
  cotacao: number | null;
  /** true se há saldo em dólar mas a cotação está vazia (dólar contou como zero). */
  usdSemCotacao: boolean;
}

/** true se o snapshot tem saldo em dólar e não tem cotação. */
function temUsdSemCotacao(base: Base, s: SnapshotPatrimonio): boolean {
  if (s.cotacaoUsd !== null) return false;
  return base.contas.some((c) => c.moeda === 'USD' && (s.saldosCentavos[c.chave] ?? 0) !== 0);
}

/** Série mensal da Riqueza, com cada conta convertida para R$. */
export function seriePatrimonio(base: Base): PontoPatrimonio[] {
  return base.patrimonio.map((s) => {
    const porConta: Record<Chave, number | null> = {};
    for (const conta of base.contas) {
      const v = s.saldosCentavos[conta.chave] ?? null;
      porConta[conta.chave] =
        s.riquezaCentavos === null || v === null
          ? null
          : conta.moeda === 'USD'
            ? Math.round(v * (s.cotacaoUsd ?? 0))
            : v;
    }
    return { mes: s.mes, riqueza: s.riquezaCentavos, porConta, cotacao: s.cotacaoUsd, usdSemCotacao: temUsdSemCotacao(base, s) };
  });
}

export interface EvolucaoPatrimonio {
  mes: string;
  riqueza: number;
  /** Último mês com dado antes deste. */
  mesAnterior: string;
  /** Quantos meses o intervalo cobre (1 normalmente; 2 se houve mês sem dado). */
  meses: number;
  variacao: number;
  aportes: number;          // Σ classificação Investimentos no intervalo
  poupanca: number;         // Σ (Receita − Gastos) no intervalo
  /** Variação − poupança; null = "sem dado" (há mês sem lançamentos no intervalo). */
  rendimentoEstimado: number | null;
  /** Meses do intervalo sem nenhum lançamento (por isso o rendimento fica null). */
  mesesSemLancamentos: string[];
  /** true se um dos dois saldos tem dólar sem cotação (variação distorcida). */
  usdSemCotacao: boolean;
}

/** Variação mês a mês, só entre meses com dado. */
export function evolucaoPatrimonio(base: Base): EvolucaoPatrimonio[] {
  const comDado = base.patrimonio.filter((s) => s.riquezaCentavos !== null);
  if (comDado.length < 2) return [];
  const todosMeses: string[] = [];
  for (let m = comDado[0]!.mes; m <= comDado[comDado.length - 1]!.mes; m = somarMeses(m, 1)) todosMeses.push(m);
  const porMes = totaisPorMes(base, todosMeses);

  const resultado: EvolucaoPatrimonio[] = [];
  for (let i = 1; i < comDado.length; i++) {
    const [ant, atual] = [comDado[i - 1]!, comDado[i]!];
    const intervalo = todosMeses.filter((m) => m > ant.mes && m <= atual.mes);
    const aportes = intervalo.reduce((s, m) => s + porMes.get(m)!.investido, 0);
    const poupanca = intervalo.reduce((s, m) => s + porMes.get(m)!.poupanca, 0);
    const variacao = atual.riquezaCentavos! - ant.riquezaCentavos!;
    const mesesSemLancamentos = intervalo.filter((m) => porMes.get(m)!.quantidade === 0);
    resultado.push({
      mes: atual.mes,
      riqueza: atual.riquezaCentavos!,
      mesAnterior: ant.mes,
      meses: intervalo.length,
      variacao,
      aportes,
      poupanca,
      rendimentoEstimado: mesesSemLancamentos.length > 0 ? null : variacao - poupanca,
      mesesSemLancamentos,
      usdSemCotacao: temUsdSemCotacao(base, ant) || temUsdSemCotacao(base, atual),
    });
  }
  return resultado;
}

/** Último mês com dado de patrimônio (até `ateMes`, inclusive). */
export function riquezaAtual(base: Base, ateMes?: string): { mes: string; riqueza: number } | null {
  for (let i = base.patrimonio.length - 1; i >= 0; i--) {
    const s = base.patrimonio[i]!;
    if (s.riquezaCentavos !== null && (!ateMes || s.mes <= ateMes)) return { mes: s.mes, riqueza: s.riquezaCentavos };
  }
  return null;
}

/**
 * Gasto médio mensal dos últimos `n` meses FECHADOS com lançamentos
 * (o mês de `hoje`, ainda incompleto, fica de fora).
 */
export function gastoMedioMensal(base: Base, hoje: string, n = 12): number | null {
  const meses = mesesComDados(base).filter((m) => m < mesDe(hoje)).slice(-n);
  const porMes = totaisPorMes(base, meses);
  const m = media(meses.map((mes) => porMes.get(mes)!.gastos));
  return m === null ? null : Math.round(m);
}

/** Quantos meses de gastos o patrimônio atual cobre. */
export function mesesDeReserva(base: Base, hoje: string): number | null {
  const atual = riquezaAtual(base);
  const gasto = gastoMedioMensal(base, hoje);
  return atual && gasto ? razao(atual.riqueza, gasto) : null;
}

export interface ResumoPatrimonio {
  inicio: { mes: string; riqueza: number };
  atual: { mes: string; riqueza: number };
  crescimento: number;
  /** crescimento ÷ riqueza inicial; null se a riqueza inicial for ≤ 0. */
  crescimentoPct: number | null;
  aportes: number;
  poupanca: number;
  /** Σ dos rendimentos dos intervalos COM dado (os "sem dado" ficam de fora). */
  rendimentoEstimado: number;
  /** true se algum intervalo ficou de fora do rendimento por falta de lançamentos. */
  rendimentoIncompleto: boolean;
}

/** Crescimento em % sobre a riqueza inicial; null se a base for ≤ 0. */
export function crescimentoPercentual(crescimento: number, riquezaInicial: number): number | null {
  return riquezaInicial > 0 ? crescimento / riquezaInicial : null;
}

/** Monta o resumo a partir do ponto inicial, do atual e dos intervalos entre eles. */
function montarResumo(
  inicio: { mes: string; riqueza: number },
  atual: { mes: string; riqueza: number },
  ev: EvolucaoPatrimonio[],
): ResumoPatrimonio {
  const crescimento = atual.riqueza - inicio.riqueza;
  return {
    inicio,
    atual,
    crescimento,
    crescimentoPct: crescimentoPercentual(crescimento, inicio.riqueza),
    aportes: ev.reduce((s, e) => s + e.aportes, 0),
    poupanca: ev.reduce((s, e) => s + e.poupanca, 0),
    rendimentoEstimado: ev.reduce((s, e) => s + (e.rendimentoEstimado ?? 0), 0),
    rendimentoIncompleto: ev.some((e) => e.rendimentoEstimado === null),
  };
}

/** Resumo do intervalo entre o primeiro e o último mês com dado. */
export function resumoPatrimonio(base: Base): ResumoPatrimonio | null {
  const ev = evolucaoPatrimonio(base);
  const primeiro = base.patrimonio.find((s) => s.riquezaCentavos !== null);
  const atual = riquezaAtual(base);
  if (!primeiro || !atual || ev.length === 0) return null;
  return montarResumo({ mes: primeiro.mes, riqueza: primeiro.riquezaCentavos! }, atual, ev);
}

/**
 * Resumo dentro de um intervalo de meses (o período escolhido no topo):
 * parte da riqueza do último mês com dado ANTES do período (ou do primeiro
 * dentro dele) e vai até o último mês com dado dentro do período.
 */
export function resumoPatrimonioNoPeriodo(base: Base, mesInicio: string, mesFim: string): ResumoPatrimonio | null {
  const atual = riquezaAtual(base, mesFim);
  const antes = riquezaAtual(base, somarMeses(mesInicio, -1));
  const primeiroDentro = base.patrimonio.find((s) => s.riquezaCentavos !== null && s.mes >= mesInicio && s.mes <= mesFim);
  const inicio = antes ?? (primeiroDentro ? { mes: primeiroDentro.mes, riqueza: primeiroDentro.riquezaCentavos! } : null);
  if (!atual || !inicio || atual.mes < mesInicio) return null;
  const ev = evolucaoPatrimonio(base).filter((e) => e.mes > inicio.mes && e.mes <= atual.mes);
  return montarResumo(inicio, atual, ev);
}

export interface FatiaConta {
  chave: Chave;
  nome: string;
  moeda: 'BRL' | 'USD';
  /** Em R$ (dólar convertido pela cotação da linha). */
  valor: number;
  participacao: number | null;
}

/** Onde o dinheiro está: saldo de cada conta no último mês com dado (até `ateMes`). */
export function composicaoPatrimonio(base: Base, ateMes?: string): { mes: string; contas: FatiaConta[] } | null {
  const ponto = seriePatrimonio(base).filter((p) => p.riqueza !== null && (!ateMes || p.mes <= ateMes)).at(-1);
  if (!ponto) return null;
  const contas = base.contas
    .map((c) => ({ chave: c.chave, nome: c.nome, moeda: c.moeda, valor: ponto.porConta[c.chave] ?? 0 }))
    .filter((c) => c.valor !== 0)
    .map((c) => ({ ...c, participacao: razao(c.valor, ponto.riqueza!) }))
    .sort((a, b) => b.valor - a.valor);
  return { mes: ponto.mes, contas };
}
