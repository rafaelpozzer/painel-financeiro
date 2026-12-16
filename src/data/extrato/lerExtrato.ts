// =============================================================================
// Porta de entrada: qualquer arquivo de extrato → ExtratoLido.
//   PDF  (começa com "%PDF")        → pdf.js + regras de pdfExtrato.ts
//   XLSX/XLS (planilha do banco)    → SheetJS vira CSV → csvExtrato.ts
//   OFX  (tem <OFX> ou OFXHEADER)   → ofx.ts
//   o resto                         → CSV
// As bibliotecas grandes (pdf.js, SheetJS) só carregam quando precisam.
// =============================================================================

import { lerCsvExtrato } from './csvExtrato';
import { lerOfx, pareceOfx } from './ofx';
import { lerLinhasPdf } from './pdfExtrato';
import { decodificarTexto, type ExtratoLido } from './tipos';

function comeca(bytes: Uint8Array, ...assinatura: number[]): boolean {
  return assinatura.every((b, i) => bytes[i] === b);
}

/**
 * Lê um extrato. Pode lançar ErroSenhaPdf (de lerPdf.ts) quando o PDF tem senha:
 * chame de novo com a senha.
 */
export async function lerExtrato(bytes: Uint8Array, nomeArquivo: string, hoje: string, senha?: string): Promise<ExtratoLido> {
  if (comeca(bytes, 0x25, 0x50, 0x44, 0x46)) {
    const { linhasDoPdf } = await import('./lerPdf');
    return lerLinhasPdf(await linhasDoPdf(bytes, senha), hoje, nomeArquivo);
  }
  // .xlsx (zip "PK") ou .xls antigo (D0 CF 11 E0)
  if (comeca(bytes, 0x50, 0x4b) || comeca(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
    const XLSX = await import('xlsx');
    const livro = XLSX.read(bytes, { type: 'array', cellDates: false, raw: false });
    const aba = livro.Sheets[livro.SheetNames[0]!]!;
    // Datas formatadas como texto (dd/mm/aaaa) e valores como aparecem na planilha.
    const csv = XLSX.utils.sheet_to_csv(aba, { FS: ';', rawNumbers: false, dateNF: 'dd/mm/yyyy' });
    return lerCsvExtrato(csv, nomeArquivo);
  }
  const texto = decodificarTexto(bytes);
  if (pareceOfx(texto)) return lerOfx(texto);
  return lerCsvExtrato(texto, nomeArquivo);
}
