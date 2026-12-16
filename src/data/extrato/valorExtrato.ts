// =============================================================================
// Valores como os bancos escrevem nos extratos (CSV e PDF).
//
//   "1.234,56"  "R$ 1.234,56"  "-R$ 50,00"  "R$ -50,00"  "-50.00"
//   "(50,00)"   → negativo (estilo contábil)
//   "50,00-"    → negativo (sinal no fim, comum em extratos de banco)
//   "50,00 D"   → negativo (D = débito);  "50,00 C" → positivo (crédito)
// =============================================================================

import { lerNumeroTexto, paraCentavos } from '../valores';

export interface ValorExtrato {
  centavos: number;
  /** true se o texto dizia claramente o sinal ("-", "+", "( )", "D", "C"). */
  sinalExplicito: boolean;
}

export function lerValorExtrato(texto: string): ValorExtrato | undefined {
  let t = texto.replace(/[\s ]+/g, ' ').trim();
  if (!t) return undefined;
  let sinal = 1;
  let explicito = false;

  // "(50,00)" → negativo
  const parenteses = /^\((.*)\)$/.exec(t);
  if (parenteses) {
    t = parenteses[1]!.trim();
    sinal = -1;
    explicito = true;
  }
  // "50,00 D" / "50,00 C" / "50,00-" / "50,00+"
  const fim = /^(.*?)\s*([DC]|-|\+)$/i.exec(t);
  if (fim && /\d/.test(fim[1]!)) {
    t = fim[1]!.trim();
    const marca = fim[2]!.toUpperCase();
    sinal *= marca === 'D' || marca === '-' ? -1 : 1;
    explicito = true;
  }
  // "-R$ 50,00" → "-50,00" (o lerNumeroTexto só aceita o sinal antes dos dígitos)
  t = t.replace(/R\$\s*/gi, '').replace(/\s+/g, '');
  if (/^[-+]/.test(t)) explicito = true;

  const n = lerNumeroTexto(t);
  if (n === undefined) return undefined;
  const centavos = paraCentavos(sinal * n) || 0;
  return { centavos, sinalExplicito: explicito };
}
