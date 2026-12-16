// =============================================================================
// Datas: conversão entre o formato do Excel e texto ISO.
//
// O Excel guarda datas como "número serial": dias desde 30/12/1899
// (ex.: 45139 = 01/08/2023). Usamos sempre UTC para não sofrer com fuso
// horário e horário de verão.
// =============================================================================

const MS_POR_DIA = 24 * 60 * 60 * 1000;
/** Dia zero do Excel (sistema 1900), em UTC. */
const EPOCA_EXCEL = Date.UTC(1899, 11, 30);

/** Faixa de anos aceita. Fora dela a data é considerada inválida. */
export const ANO_MINIMO = 2000;
export const ANO_MAXIMO = 2100;

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Monta "AAAA-MM-DD" a partir de ano, mês (1-12) e dia. */
export function isoDe(ano: number, mes: number, dia: number): string {
  return `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
}

/** "2026-03-14" → "2026-03" */
export function mesDe(iso: string): string {
  return iso.slice(0, 7);
}

/** Número serial do Excel → "AAAA-MM-DD". Horas (parte decimal) são descartadas. */
export function serialParaIso(serial: number): string {
  const d = new Date(EPOCA_EXCEL + Math.floor(serial) * MS_POR_DIA);
  return isoDe(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** "AAAA-MM-DD" → número serial do Excel. */
export function isoParaSerial(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(a!, m! - 1, d!) - EPOCA_EXCEL) / MS_POR_DIA);
}

/** Confere se ano/mês/dia formam uma data real (ex.: 31/02 não existe). */
function dataExiste(ano: number, mes: number, dia: number): boolean {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/**
 * Converte o conteúdo de uma célula de data para "AAAA-MM-DD".
 * Aceita: número serial do Excel, objeto Date, texto "dd/mm/aaaa"
 * (ou "dd-mm-aaaa", "dd.mm.aaaa") e texto ISO "aaaa-mm-dd".
 * Devolve null se não conseguir entender ou se o ano estiver fora da faixa.
 */
export function lerData(valor: unknown): string | null {
  let iso: string | null = null;

  if (typeof valor === 'number' && Number.isFinite(valor)) {
    iso = serialParaIso(valor);
  } else if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    // O SheetJS (com cellDates) cria datas no fuso local; usamos os campos locais.
    iso = isoDe(valor.getFullYear(), valor.getMonth() + 1, valor.getDate());
  } else if (typeof valor === 'string') {
    const t = valor.trim();
    let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
    if (m) {
      const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (dataExiste(ano, mes, dia)) iso = isoDe(ano, mes, dia);
    } else {
      m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
      if (m) {
        const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
        if (dataExiste(ano, mes, dia)) iso = isoDe(ano, mes, dia);
      } else if (/^\d+(\.\d+)?$/.test(t)) {
        // Número serial que veio como texto.
        iso = serialParaIso(Number(t));
      }
    }
  }

  if (iso === null) return null;
  const ano = Number(iso.slice(0, 4));
  if (ano < ANO_MINIMO || ano > ANO_MAXIMO) return null;
  return iso;
}

/** "2026-03" + n meses → "AAAA-MM" (n pode ser negativo). */
export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  const total = a! * 12 + (m! - 1) + n;
  return `${Math.floor(total / 12)}-${doisDigitos((total % 12) + 1)}`;
}

/** Quantidade de dias de um mês "AAAA-MM". */
export function diasNoMes(mes: string): number {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a!, m!, 0)).getUTCDate();
}
