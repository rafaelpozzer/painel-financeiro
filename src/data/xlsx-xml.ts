// =============================================================================
// Edição "cirúrgica" de arquivos .xlsx.
//
// Um .xlsx é um ZIP com arquivos XML dentro. Em vez de abrir e regravar a
// planilha inteira com uma biblioteca (o que perderia formatação, tabelas e
// gráficos), estes utilitários abrem o ZIP com o fflate, trocam só as
// células necessárias no XML e fecham o ZIP de novo. Todo o resto fica
// intacto.
//
// Usado pelos scripts (gerador da planilha falsa e limpeza do modelo) e pelo
// app, para exportar o backup no formato da planilha (exportarPlanilha.ts).
// Roda inteiro no aparelho: nada é enviado para fora.
// =============================================================================

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/** Conteúdo do ZIP: caminho interno → bytes. */
export type ArquivosZip = Record<string, Uint8Array>;

export function abrirXlsx(bytes: Uint8Array): ArquivosZip {
  return unzipSync(bytes);
}

export function fecharXlsx(arquivos: ArquivosZip): Uint8Array {
  return zipSync(arquivos, { level: 6 });
}

export function lerXml(arquivos: ArquivosZip, caminho: string): string {
  const bytes = arquivos[caminho];
  if (!bytes) throw new Error(`Arquivo interno não encontrado: ${caminho}`);
  return strFromU8(bytes);
}

export function gravarXml(arquivos: ArquivosZip, caminho: string, xml: string): void {
  arquivos[caminho] = strToU8(xml);
}

/** Escapa texto para dentro de XML. */
export function escaparXml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function desescaparXml(texto: string): string {
  return texto
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Descobre o arquivo XML de uma aba pelo nome (ex.: "Entrada" →
 * "xl/worksheets/sheet1.xml"), lendo workbook.xml e seus relacionamentos.
 */
export function caminhoDaAba(arquivos: ArquivosZip, nomeAba: string): string {
  const livro = lerXml(arquivos, 'xl/workbook.xml');
  const rels = lerXml(arquivos, 'xl/_rels/workbook.xml.rels');
  for (const m of livro.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = m[0];
    const nome = desescaparXml(/\bname="([^"]*)"/.exec(tag)?.[1] ?? '');
    if (nome !== nomeAba) continue;
    const rid = /\br:id="([^"]*)"/.exec(tag)?.[1];
    const rel = new RegExp(`<Relationship\\b[^>]*\\bId="${rid}"[^>]*>`).exec(rels)?.[0];
    const alvo = rel && /\bTarget="([^"]*)"/.exec(rel)?.[1];
    if (!alvo) break;
    return alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
  }
  throw new Error(`Aba não encontrada: ${nomeAba}`);
}

// -----------------------------------------------------------------------------
// Referências de célula
// -----------------------------------------------------------------------------

/** "C" → 3, "AA" → 27 */
export function indiceColuna(letras: string): number {
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function partesRef(ref: string): { coluna: string; linha: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new Error(`Referência inválida: ${ref}`);
  return { coluna: m[1]!, linha: Number(m[2]) };
}

/** Conteúdo a gravar numa célula. */
export type ConteudoCelula =
  | { numero: number }
  | { texto: string }
  | { formula: string }
  | { vazio: true };

// -----------------------------------------------------------------------------
// Edição de uma aba
// -----------------------------------------------------------------------------

/**
 * Representa o XML de uma aba já "fatiado" por linha, para editar milhares
 * de células sem varrer o arquivo inteiro a cada mudança.
 */
export class AbaXml {
  private antes: string;
  private depois: string;
  private linhas = new Map<number, string>();

  constructor(xml: string) {
    const ini = xml.indexOf('<sheetData');
    const fimAbertura = xml.indexOf('>', ini);
    // <sheetData/> (aba vazia) vira <sheetData></sheetData>.
    if (xml[fimAbertura - 1] === '/') {
      this.antes = xml.slice(0, fimAbertura - 1) + '>';
      this.depois = '</sheetData>' + xml.slice(fimAbertura + 1);
      return;
    }
    const fim = xml.indexOf('</sheetData>');
    this.antes = xml.slice(0, fimAbertura + 1);
    this.depois = xml.slice(fim);
    const corpo = xml.slice(fimAbertura + 1, fim);
    for (const m of corpo.matchAll(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) {
      const r = Number(/\br="(\d+)"/.exec(m[0])?.[1]);
      this.linhas.set(r, m[0]);
    }
  }

  /** Remonta o XML completo da aba (atualizando a etiqueta <dimension>). */
  toString(): string {
    const ordenadas = [...this.linhas.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const ultima = this.ultimaLinha();
    const antes = this.antes.replace(
      /(<dimension\s+ref="[A-Z]+\d+:[A-Z]+)(\d+)"/,
      (t, prefixo: string, linha: string) => (Number(linha) < ultima ? `${prefixo}${ultima}"` : t),
    );
    return antes + ordenadas.join('') + this.depois;
  }

  /** Último número de linha existente. */
  ultimaLinha(): number {
    return Math.max(0, ...this.linhas.keys());
  }

  /** Estilo padrão de uma coluna (elemento <cols> da aba), se houver. */
  estiloDaColuna(coluna: string): string | undefined {
    const alvo = indiceColuna(coluna);
    for (const m of this.antes.matchAll(/<col\b[^>]*>/g)) {
      const min = Number(/\bmin="(\d+)"/.exec(m[0])?.[1]);
      const max = Number(/\bmax="(\d+)"/.exec(m[0])?.[1]);
      const s = /\bstyle="(\d+)"/.exec(m[0])?.[1];
      if (alvo >= min && alvo <= max && s) return s;
    }
    return undefined;
  }

  /** Estilo (atributo s) de uma célula existente, se houver. */
  estiloDe(ref: string): string | null {
    const { linha } = partesRef(ref);
    const xmlLinha = this.linhas.get(linha);
    if (!xmlLinha) return null;
    const cel = acharCelula(xmlLinha, ref);
    return cel ? /\bs="(\d+)"/.exec(cel.atributos)?.[1] ?? null : null;
  }

  /**
   * Grava uma célula, mantendo o estilo (s) que ela já tinha. Se a linha ou a
   * célula não existirem, são criadas na posição certa. `estilo` força um s.
   */
  definir(ref: string, conteudo: ConteudoCelula, estilo?: string | null): void {
    const { coluna, linha } = partesRef(ref);
    let xmlLinha = this.linhas.get(linha) ?? `<row r="${linha}"></row>`;
    if (xmlLinha.endsWith('/>')) xmlLinha = xmlLinha.slice(0, -2) + '></row>';

    const existente = acharCelula(xmlLinha, ref);
    // Estilo: o forçado; senão o da célula existente; senão o da coluna
    // (é o que o Excel faz quando você digita numa célula nova).
    const s =
      estilo ??
      (existente ? /\bs="(\d+)"/.exec(existente.atributos)?.[1] : undefined) ??
      this.estiloDaColuna(coluna);
    const nova = montarCelula(ref, conteudo, s ?? null);

    if (existente) {
      xmlLinha = xmlLinha.slice(0, existente.inicio) + nova + xmlLinha.slice(existente.fim);
    } else {
      // Insere antes da primeira célula de coluna maior (ordem obrigatória).
      const alvo = indiceColuna(coluna);
      let pos = xmlLinha.lastIndexOf('</row>');
      for (const m of xmlLinha.matchAll(/<c\b[^>]*?\br="([A-Z]+)\d+"/g)) {
        if (indiceColuna(m[1]!) > alvo) { pos = m.index!; break; }
      }
      xmlLinha = xmlLinha.slice(0, pos) + nova + xmlLinha.slice(pos);
    }
    this.linhas.set(linha, xmlLinha);
  }

  /**
   * Remove os valores em cache de TODAS as células com fórmula, para o
   * Excel recalcular ao abrir. Simula uma planilha "sem cache".
   */
  limparCacheDeFormulas(): void {
    for (const [r, xmlLinha] of this.linhas) {
      const nova = xmlLinha.replace(
        /<c\b([^>]*?)>(<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>))<v>[\s\S]*?<\/v><\/c>/g,
        (_t, atributos: string, formula: string) => `<c${atributos.replace(/\st="[^"]*"/, '')}>${formula}</c>`,
      );
      this.linhas.set(r, nova);
    }
  }
}

interface CelulaAchada { inicio: number; fim: number; atributos: string }

function acharCelula(xmlLinha: string, ref: string): CelulaAchada | null {
  const re = new RegExp(`<c\\s+r="${ref}"([^>]*?)(?:\\/>|>[\\s\\S]*?<\\/c>)`);
  const m = re.exec(xmlLinha);
  if (!m) return null;
  return { inicio: m.index, fim: m.index + m[0].length, atributos: m[1] ?? '' };
}

function montarCelula(ref: string, conteudo: ConteudoCelula, estilo: string | null): string {
  const s = estilo ? ` s="${estilo}"` : '';
  if ('numero' in conteudo) return `<c r="${ref}"${s}><v>${conteudo.numero}</v></c>`;
  if ('texto' in conteudo) {
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escaparXml(conteudo.texto)}</t></is></c>`;
  }
  if ('formula' in conteudo) return `<c r="${ref}"${s}><f>${escaparXml(conteudo.formula)}</f></c>`;
  return `<c r="${ref}"${s}/>`;
}

// -----------------------------------------------------------------------------
// Ajustes no livro
// -----------------------------------------------------------------------------

/**
 * Remove metadados pessoais: autor, "modificado por", data de impressão,
 * caminho original do arquivo (SharePoint/OneDrive) e IDs de revisão.
 */
export function limparMetadados(arquivos: ArquivosZip): void {
  if (arquivos['docProps/core.xml']) {
    let core = lerXml(arquivos, 'docProps/core.xml');
    core = core
      .replace(/<dc:creator>[\s\S]*?<\/dc:creator>/, '<dc:creator></dc:creator>')
      .replace(/<cp:lastModifiedBy>[\s\S]*?<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy></cp:lastModifiedBy>')
      .replace(/<cp:lastPrinted>[\s\S]*?<\/cp:lastPrinted>/, '');
    gravarXml(arquivos, 'docProps/core.xml', core);
  }
  if (arquivos['docProps/app.xml']) {
    let app = lerXml(arquivos, 'docProps/app.xml');
    app = app
      .replace(/<Company>[\s\S]*?<\/Company>/, '<Company></Company>')
      .replace(/<Manager>[\s\S]*?<\/Manager>/, '');
    gravarXml(arquivos, 'docProps/app.xml', app);
  }
  let livro = lerXml(arquivos, 'xl/workbook.xml');
  livro = livro
    .replace(/<mc:AlternateContent\b[^>]*>(?:(?!<\/mc:AlternateContent>)[\s\S])*?absPath[\s\S]*?<\/mc:AlternateContent>/g, '')
    .replace(/<xr:revisionPtr\b[^>]*\/>/g, '');
  gravarXml(arquivos, 'xl/workbook.xml', livro);
}

/** Pede ao Excel para recalcular todas as fórmulas ao abrir o arquivo. */
export function forcarRecalculo(arquivos: ArquivosZip): void {
  let livro = lerXml(arquivos, 'xl/workbook.xml');
  if (/<calcPr\b[^>]*fullCalcOnLoad=/.test(livro)) return;
  livro = /<calcPr\b/.test(livro)
    ? livro.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"')
    : livro.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
  gravarXml(arquivos, 'xl/workbook.xml', livro);
}

/**
 * Faz o "Acompanhamento mensal" do Orçamento seguir o mês atual sozinho:
 * K5 = DATA(ANO(HOJE());MÊS(HOJE());1). (No XML a fórmula fica em inglês,
 * como o Excel guarda internamente; ele mostra em português ao abrir.)
 */
export function orcamentoNoMesAtual(arquivos: ArquivosZip, nomeAba = 'Orçamento', ref = 'K5'): void {
  const caminho = caminhoDaAba(arquivos, nomeAba);
  const aba = new AbaXml(lerXml(arquivos, caminho));
  aba.definir(ref, { formula: 'DATE(YEAR(TODAY()),MONTH(TODAY()),1)' });
  gravarXml(arquivos, caminho, aba.toString());
}
