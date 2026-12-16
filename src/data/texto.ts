// =============================================================================
// Funções de texto usadas para comparar nomes vindos da planilha.
// =============================================================================

import type { Chave } from './tipos';

/**
 * Gera a chave de comparação de um texto:
 * - normaliza Unicode (é composto vs. e + acento viram o mesmo),
 * - troca espaços repetidos/quebras de linha/nbsp por um espaço só,
 * - tira espaços das pontas,
 * - deixa tudo em minúsculas.
 *
 * Acentos são MANTIDOS: "Saúde" e "Saude" são categorias diferentes.
 *
 * Ex.: "  Necessidades  Básicas " → "necessidades básicas"
 */
export function chaveDe(texto: unknown): Chave {
  if (texto === null || texto === undefined) return '';
  return String(texto)
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLocaleLowerCase('pt-BR');
}

/** Texto "limpo" para exibir: igual à chave, mas sem mudar maiúsculas. */
export function textoLimpo(texto: unknown): string {
  if (texto === null || texto === undefined) return '';
  return String(texto).normalize('NFC').replace(/\s+/gu, ' ').trim();
}

/** true se a célula está vazia (null, undefined ou só espaços). */
export function celulaVazia(valor: unknown): boolean {
  return valor === null || valor === undefined || textoLimpo(valor) === '';
}
