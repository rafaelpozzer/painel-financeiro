// =============================================================================
// Filtros, ordenação e total da lista de lançamentos (tela "Entrada").
// Também é o destino do drill-down: tocar numa fatia/barra/card monta um
// FiltroLancamentos e abre a lista já filtrada.
// =============================================================================

import { CHAVE_SEM_CATEGORIA } from '../data/normalizar';
import { chaveDe } from '../data/texto';
import { lerValorDigitado } from '../data/valores';
import type { Chave, Classificacao, Lancamento } from '../data/tipos';
import { dentroDoPeriodo, type Periodo } from './periodo';

export interface FiltroLancamentos {
  periodo?: Periodo;
  /**
   * Texto procurado na observação, no nome do fluxo e na forma de pagamento.
   * Se o texto é um valor ("45,90", "1.500"), acha também os lançamentos
   * com esse valor (positivo ou negativo).
   */
  busca?: string;
  tipos?: Chave[];
  /** Chaves de categoria; use CHAVE_SEM_CATEGORIA para "Sem categoria". */
  categorias?: Chave[];
  classificacoes?: Classificacao[];
  /** Faixa de valor em centavos (inclusive). */
  valorMin?: number;
  valorMax?: number;
}

export type CampoOrdenacao = 'data' | 'valor' | 'fluxo';
export type Direcao = 'asc' | 'desc';

/** Busca sem diferenciar maiúsculas e ACENTOS ("saude" acha "Saúde"). */
function semAcento(texto: string): string {
  return chaveDe(texto).normalize('NFD').replace(/\p{M}/gu, '');
}

export function filtrarLancamentos(lancamentos: readonly Lancamento[], f: FiltroLancamentos): Lancamento[] {
  const busca = f.busca ? semAcento(f.busca) : '';
  // Só vale como valor se tiver dígito e nada além de número/R$/sinal.
  const valorBuscado = f.busca && /\d/.test(f.busca) && /^[\sR$+\-\d.,]+$/i.test(f.busca.trim()) ? lerValorDigitado(f.busca) : undefined;
  return lancamentos.filter((l) => {
    if (f.periodo && !dentroDoPeriodo(l.data, f.periodo)) return false;
    if (f.tipos?.length && !f.tipos.includes(l.tipoChave)) return false;
    if (f.categorias?.length && !f.categorias.includes(l.categoriaChave ?? CHAVE_SEM_CATEGORIA)) return false;
    if (f.classificacoes?.length && !f.classificacoes.includes(l.classificacao)) return false;
    if (f.valorMin !== undefined && l.valorCentavos < f.valorMin) return false;
    if (f.valorMax !== undefined && l.valorCentavos > f.valorMax) return false;
    if (busca) {
      const noTexto = semAcento(`${l.observacao} ${l.fluxo} ${l.formaPagamento ?? ''}`).includes(busca);
      const noValor = valorBuscado !== undefined && valorBuscado !== 0 && Math.abs(l.valorCentavos) === Math.abs(valorBuscado);
      if (!noTexto && !noValor) return false;
    }
    return true;
  });
}

export function ordenarLancamentos(lancamentos: readonly Lancamento[], campo: CampoOrdenacao, direcao: Direcao): Lancamento[] {
  const sinal = direcao === 'asc' ? 1 : -1;
  return [...lancamentos].sort((a, b) => {
    let c = 0;
    if (campo === 'valor') c = a.valorCentavos - b.valorCentavos;
    else if (campo === 'fluxo') c = a.fluxo.localeCompare(b.fluxo, 'pt-BR');
    else c = a.data.localeCompare(b.data);
    // Desempate estável: data e linha da planilha.
    return sinal * (c || a.data.localeCompare(b.data) || a.linha - b.linha);
  });
}

export function totalDosLancamentos(lancamentos: readonly Lancamento[]): number {
  return lancamentos.reduce((s, l) => s + l.valorCentavos, 0);
}

/** Quantos filtros estão ativos (para o "Filtros (2)" e os chips). */
export function quantidadeDeFiltros(f: FiltroLancamentos): number {
  return (
    (f.busca ? 1 : 0) +
    (f.tipos?.length ? 1 : 0) +
    (f.categorias?.length ? 1 : 0) +
    (f.classificacoes?.length ? 1 : 0) +
    (f.valorMin !== undefined || f.valorMax !== undefined ? 1 : 0)
  );
}
