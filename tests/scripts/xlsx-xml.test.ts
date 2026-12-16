// Testes dos utilitários que editam o XML do .xlsx (usados pelos scripts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AbaXml,
  abrirXlsx,
  caminhoDaAba,
  escaparXml,
  indiceColuna,
  lerXml,
  limparMetadados,
  textoParaCelula,
} from '../../src/data/xlsx-xml';

const ABA = (linhas: string) =>
  `<worksheet><cols><col min="3" max="3" style="87"/></cols><sheetData>${linhas}</sheetData><x/></worksheet>`;

describe('AbaXml', () => {
  it('troca uma célula mantendo o estilo', () => {
    const aba = new AbaXml(ABA('<row r="3"><c r="A3" s="88"/><c r="B3" s="89"/></row>'));
    aba.definir('A3', { numero: 45000 });
    expect(aba.toString()).toContain('<c r="A3" s="88"><v>45000</v></c><c r="B3" s="89"/>');
  });

  it('não confunde A3 com A30', () => {
    const aba = new AbaXml(ABA('<row r="3"><c r="A30" s="1"/><c r="A3" s="2"/></row>'));
    aba.definir('A3', { numero: 1 });
    expect(aba.toString()).toContain('<c r="A30" s="1"/><c r="A3" s="2"><v>1</v></c>');
  });

  it('insere célula nova na ordem certa, com o estilo da coluna', () => {
    const aba = new AbaXml(ABA('<row r="3"><c r="A3" s="88"/><c r="D3" s="96"/></row>'));
    aba.definir('C3', { texto: 'A & B' });
    expect(aba.toString()).toContain(
      '<c r="A3" s="88"/><c r="C3" s="87" t="inlineStr"><is><t xml:space="preserve">A &amp; B</t></is></c><c r="D3" s="96"/>',
    );
  });

  it('cria linhas novas em ordem', () => {
    const aba = new AbaXml(ABA('<row r="1"><c r="A1"/></row><row r="5"><c r="A5"/></row>'));
    aba.definir('B3', { formula: 'SUM(A1:A2)' });
    expect(aba.toString()).toMatch(/<row r="1">.*<row r="3"><c r="B3"><f>SUM\(A1:A2\)<\/f><\/c><\/row><row r="5">/);
    expect(aba.ultimaLinha()).toBe(5);
  });

  it('remove o cache das fórmulas', () => {
    const aba = new AbaXml(
      ABA('<row r="3"><c r="D3" s="96" t="str"><f>X()</f><v>Cuidado</v></c><c r="I3" t="e"><f t="shared" si="0"/><v>#N/A</v></c><c r="B3"><v>7</v></c></row>'),
    );
    aba.limparCacheDeFormulas();
    expect(aba.toString()).toContain('<c r="D3" s="96"><f>X()</f></c><c r="I3"><f t="shared" si="0"/></c><c r="B3"><v>7</v></c>');
  });
});

describe('modelo e metadados', () => {
  const arquivos = abrirXlsx(readFileSync('dados/ControleFinanceiro_VR.xlsx'));

  it('acha o XML de cada aba pelo nome', () => {
    expect(caminhoDaAba(arquivos, 'Entrada')).toBe('xl/worksheets/sheet1.xml');
    expect(caminhoDaAba(arquivos, 'Patrimônio')).toBe('xl/worksheets/sheet4.xml');
    expect(() => caminhoDaAba(arquivos, 'Não existe')).toThrow();
  });

  it('o modelo do repositório está sem metadados pessoais', () => {
    expect(lerXml(arquivos, 'docProps/core.xml')).toContain('<dc:creator></dc:creator>');
    expect(lerXml(arquivos, 'docProps/core.xml')).toContain('<cp:lastModifiedBy></cp:lastModifiedBy>');
    expect(lerXml(arquivos, 'xl/workbook.xml')).not.toMatch(/absPath|sharepoint|revisionPtr/i);
  });

  it('limparMetadados apaga autor e caminho', () => {
    const falso = {
      'docProps/core.xml': new TextEncoder().encode('<x><dc:creator>Fulano</dc:creator><cp:lastModifiedBy>Fulano</cp:lastModifiedBy></x>'),
      'xl/workbook.xml': new TextEncoder().encode(
        '<workbook><mc:AlternateContent xmlns:mc="m"><mc:Choice><x15ac:absPath url="https://empresa.sharepoint.com/"/></mc:Choice></mc:AlternateContent><xr:revisionPtr a="1"/><sheets/></workbook>',
      ),
    };
    limparMetadados(falso);
    expect(lerXml(falso, 'docProps/core.xml')).not.toContain('Fulano');
    expect(lerXml(falso, 'xl/workbook.xml')).toBe('<workbook><sheets/></workbook>');
  });

  it('o Orçamento do modelo acompanha o mês atual (K5)', () => {
    const xml = lerXml(arquivos, caminhoDaAba(arquivos, 'Orçamento'));
    expect(xml).toContain('<c r="K5" s="15"><f>DATE(YEAR(TODAY()),MONTH(TODAY()),1)</f></c>');
  });

  it('converte letras de coluna', () => {
    expect(indiceColuna('A')).toBe(1);
    expect(indiceColuna('AA')).toBe(27);
  });
});

describe('texto seguro para XML', () => {
  it('remove caracteres proibidos no XML e surrogates soltos', () => {
    const sujo = 'a\u0000b\u0008c\u000Bd\u000Ce\u001Ff\uFFFEg\uFFFFh\uD800i\uDC00j';
    expect(escaparXml(sujo)).toBe('abcdefghij');
    // tab, quebra de linha, retorno e emoji (par completo) ficam
    expect(escaparXml('x\ty\nz\r😀 & <')).toBe('x\ty\nz\r😀 &amp; &lt;');
  });

  it('corta o texto da célula em 32.767 caracteres sem partir emoji', () => {
    expect(textoParaCelula('a'.repeat(40000))).toHaveLength(32767);
    const comEmoji = 'a'.repeat(32766) + '😀';
    expect(textoParaCelula(comEmoji)).toBe('a'.repeat(32766));
    const aba = new AbaXml(ABA(''));
    aba.definir('A1', { texto: 'b'.repeat(33000) + '\u0001' });
    expect(aba.toString()).toContain('b'.repeat(32767) + '</t>');
    expect(aba.toString()).not.toContain('b'.repeat(32768));
  });
});
