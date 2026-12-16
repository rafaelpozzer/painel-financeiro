// =============================================================================
// Extrato bancário: o que sai da leitura de um arquivo OFX, CSV ou PDF.
//
// Convenção de sinal (a mesma de um extrato de CONTA):
//   valor POSITIVO = dinheiro que ENTROU (salário, Pix recebido, estorno)
//   valor NEGATIVO = dinheiro que SAIU (compra, conta paga, Pix enviado)
// Faturas de cartão que mostram compras como valores positivos são viradas
// para essa convenção na leitura (e a tela permite inverter, se errar).
// =============================================================================

export type FormatoExtrato = 'OFX' | 'CSV' | 'PDF';

/** Uma linha do extrato, já entendida. */
export interface LinhaExtrato {
  data: string;          // "AAAA-MM-DD"
  descricao: string;     // como veio do banco ("UBER *TRIP", "PIX RECEBIDO FULANO")
  valorCentavos: number; // + entrou, - saiu (nunca zero)
}

/** Resultado da leitura de um arquivo de extrato. */
export interface ExtratoLido {
  formato: FormatoExtrato;
  linhas: LinhaExtrato[];
  /** Problemas encontrados (linhas puladas, colunas não achadas...). */
  avisos: string[];
  /** true = parece fatura de cartão (só informativo; os sinais já estão na convenção). */
  ehCartao: boolean;
}

/**
 * Bytes do arquivo → texto. Tenta UTF-8; se o arquivo não for UTF-8 válido
 * (muitos bancos geram OFX/CSV em Windows-1252), usa Windows-1252.
 */
export function decodificarTexto(bytes: Uint8Array): string {
  let texto: string;
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    texto = new TextDecoder('windows-1252').decode(bytes);
  }
  return texto.replace(/^﻿/, ''); // tira o BOM
}

/** Texto para comparar descrições/cabeçalhos: minúsculas, sem acento, espaços simples. */
export function semAcento(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Ano de 2 dígitos → 4 dígitos ("26" → 2026). */
export function anoCompleto(ano: number): number {
  return ano < 100 ? 2000 + ano : ano;
}

/** dia/mês/ano → "AAAA-MM-DD", ou null se a data não existe. */
export function dataIso(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  if (ano < 2000 || ano > 2100) return null;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
