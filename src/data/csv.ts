// =============================================================================
// Exportação dos lançamentos (filtrados) em CSV, no formato que o Excel
// brasileiro abre direto: separador ";", vírgula decimal, data dd/mm/aaaa e
// BOM UTF-8 (para os acentos aparecerem certos).
// =============================================================================

import type { Categoria, Lancamento } from './tipos';

/**
 * Texto livre (Fluxo, Observação...) que começa com = + - @ (ou tab/retorno)
 * seria lido pelo Excel como FÓRMULA ("injeção de fórmula"). Um apóstrofo na
 * frente faz o Excel tratar como texto.
 */
export function protegerTexto(texto: string): string {
  return /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
}

/** Coloca aspas quando necessário (texto com ; " ou quebra de linha). */
function campo(texto: string): string {
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** "2026-03-14" → "14/03/2026" */
export function dataBr(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** 123456 → "1234,56" (sem separador de milhar, para o Excel ler como número). */
function valorCsv(centavos: number): string {
  const sinal = centavos < 0 ? '-' : '';
  const abs = Math.abs(centavos);
  return `${sinal}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

export function gerarCsv(lancamentos: readonly Lancamento[], categorias: readonly Categoria[]): string {
  const tipoNome = new Map(categorias.map((c) => [c.tipoChave, c.tipoNome]));
  const linhas = [['Data', 'Valor (R$)', 'Fluxo', 'Tipo de Fluxo', 'Classificação', 'Observação', 'Linha na planilha']];
  for (const l of lancamentos) {
    linhas.push([
      dataBr(l.data),
      valorCsv(l.valorCentavos),
      protegerTexto(l.fluxo),
      protegerTexto(tipoNome.get(l.tipoChave) ?? 'Sem categoria'),
      l.classificacao,
      protegerTexto(l.observacao),
      // Lançamento criado no app não tem linha na planilha: fica vazio.
      l.linha > 0 ? String(l.linha) : '',
    ]);
  }
  return '﻿' + linhas.map((l) => l.map(campo).join(';')).join('\r\n') + '\r\n';
}
