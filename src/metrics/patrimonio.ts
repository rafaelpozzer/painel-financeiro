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
// =============================================================================

import { mesDe, somarMeses } from '../data/datas';
import type { Chave } from '../data/tipos';
import { razao } from './comparacao';
import { media } from './estatistica';
import { mesesComDados, totaisPorMes, type Base } from './totais';

export interface PontoPatrimonio {
  mes: string;
  riqueza: number | null;
  /** Saldo de cada conta em R$ (dólar já convertido pela cotação da linha). */
  porConta: Record<Chave, number | null>;
  cotacao: number | null;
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
    return { mes: s.mes, riqueza: s.riquezaCentavos, porConta, cotacao: s.cotacaoUsd };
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
  rendimentoEstimado: number;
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
    resultado.push({
      mes: atual.mes,
      riqueza: atual.riquezaCentavos!,
      mesAnterior: ant.mes,
      meses: intervalo.length,
      variacao,
      aportes,
      poupanca,
      rendimentoEstimado: variacao - poupanca,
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
  aportes: number;
  poupanca: number;
  rendimentoEstimado: number;
}

/** Resumo do intervalo entre o primeiro e o último mês com dado. */
export function resumoPatrimonio(base: Base): ResumoPatrimonio | null {
  const ev = evolucaoPatrimonio(base);
  const primeiro = base.patrimonio.find((s) => s.riquezaCentavos !== null);
  const atual = riquezaAtual(base);
  if (!primeiro || !atual || ev.length === 0) return null;
  return {
    inicio: { mes: primeiro.mes, riqueza: primeiro.riquezaCentavos! },
    atual,
    crescimento: atual.riqueza - primeiro.riquezaCentavos!,
    aportes: ev.reduce((s, e) => s + e.aportes, 0),
    poupanca: ev.reduce((s, e) => s + e.poupanca, 0),
    rendimentoEstimado: ev.reduce((s, e) => s + e.rendimentoEstimado, 0),
  };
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
  return {
    inicio,
    atual,
    crescimento: atual.riqueza - inicio.riqueza,
    aportes: ev.reduce((s, e) => s + e.aportes, 0),
    poupanca: ev.reduce((s, e) => s + e.poupanca, 0),
    rendimentoEstimado: ev.reduce((s, e) => s + e.rendimentoEstimado, 0),
  };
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
