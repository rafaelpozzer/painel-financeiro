// =============================================================================
// Leitura de extrato OFX ("arquivo para Money", "OFX", "Quicken").
//
// O OFX antigo (SGML, versão 1.x) não fecha as tags de campo:
//   <STMTTRN>
//   <TRNTYPE>DEBIT
//   <DTPOSTED>20261205120000[-3:BRT]
//   <TRNAMT>-45.90
//   <MEMO>UBER *TRIP
//   </STMTTRN>
// O OFX 2.x (XML) fecha. As expressões abaixo aceitam os dois jeitos.
// No OFX o sinal já segue a convenção (negativo = saiu), inclusive em fatura
// de cartão (<CCSTMTRS>).
// =============================================================================

import { dataIso, type ExtratoLido, type LinhaExtrato } from './tipos';

/** Lê o valor de um campo dentro de um bloco <STMTTRN>. */
function campo(bloco: string, nome: string): string {
  const m = new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i').exec(bloco);
  return (m?.[1] ?? '').trim();
}

/** Desfaz os escapes de XML/SGML mais comuns. */
function desescapar(t: string): string {
  return t
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&');
}

/** "-45.90" (ou "-45,90", que alguns bancos usam) → centavos. */
function valorOfx(t: string): number | undefined {
  let s = t.replace(/\s/g, '');
  // OFX não usa separador de milhar. Só vírgula = decimal.
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(s)) return undefined;
  return Math.round(Number(s) * 100);
}

/** "20261205120000[-3:BRT]" → "2026-12-05". */
function dataOfx(t: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(t);
  return m ? dataIso(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

/** true se o texto parece um OFX. */
export function pareceOfx(texto: string): boolean {
  return /<OFX>/i.test(texto) || /OFXHEADER/i.test(texto);
}

export function lerOfx(texto: string): ExtratoLido {
  const avisos: string[] = [];
  const linhas: LinhaExtrato[] = [];
  const blocos = texto.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? [];
  let n = 0;
  for (const bloco of blocos) {
    n++;
    const data = dataOfx(campo(bloco, 'DTPOSTED'));
    const valor = valorOfx(campo(bloco, 'TRNAMT'));
    if (!data || valor === undefined) {
      avisos.push(`Transação ${n}: data ou valor ilegível (pulada).`);
      continue;
    }
    if (valor === 0) continue;
    // NAME costuma ser curto/cortado e MEMO mais completo; junta os dois sem repetir.
    const nome = desescapar(campo(bloco, 'NAME'));
    const memo = desescapar(campo(bloco, 'MEMO'));
    let descricao: string;
    if (!nome || memo.includes(nome)) descricao = memo;
    else if (!memo || nome.includes(memo)) descricao = nome;
    else descricao = `${nome} - ${memo}`;
    linhas.push({ data, descricao: descricao || 'Sem descrição', valorCentavos: valor });
  }
  if (blocos.length === 0) avisos.push('Nenhuma transação encontrada no arquivo OFX.');
  return { formato: 'OFX', linhas, avisos, ehCartao: /<CCSTMTRS>/i.test(texto) };
}
