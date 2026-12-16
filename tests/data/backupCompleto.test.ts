// Backup que RESTAURA: a cópia completa do app vai numa aba oculta do .xlsx.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { ABA_BACKUP } from '../../src/data/backupEmbutido';
import { apagarPatrimonio, mesclarImportacao, restaurarBackup, salvarLancamento } from '../../src/data/edicao';
import { exportarPlanilha } from '../../src/data/exportarPlanilha';
import { lerPlanilha } from '../../src/data/lerPlanilha';
import type { DadosApp } from '../../src/data/tipos';
import { AbaXml, abrirXlsx, caminhoDaAba, fecharXlsx, gravarXml, lerXml } from '../../src/data/xlsx-xml';
import { gerarDadosFalsos } from '../../scripts/lib/dados-falsos';
import { preencherModelo } from '../../scripts/lib/preencher-modelo';

const MODELO = new Uint8Array(readFileSync('dados/ControleFinanceiro_VR.xlsx'));
const AGORA = '2026-12-16T12:00:00.000Z';
const DEPOIS = '2026-12-20T08:00:00.000Z';

describe('backup com cópia completa do app', () => {
  let app: DadosApp;
  let arquivo: Uint8Array;
  const metas = { percentuais: { lazer: 0.2 } };

  beforeAll(() => {
    const falsa = lerPlanilha(preencherModelo(MODELO, gerarDadosFalsos({ fim: '2026-12', semente: 42 }), { rendaPrevista: 9000 }), 'f.xlsx');
    app = mesclarImportacao(null, falsa, AGORA).dados;
    // Cria um lançamento no app e corrige um que veio da planilha.
    app = salvarLancamento(app, { data: '2026-12-15', valorCentavos: 4321, fluxo: 'Supermercado', observacao: 'feira' }, AGORA, undefined, () => 'A-novo');
    const daPlanilha = app.lancamentos.find((l) => l.origem && l.fluxo === 'Supermercado')!;
    app = salvarLancamento(app, { data: daPlanilha.data, valorCentavos: daPlanilha.valorCentavos + 100, fluxo: 'Supermercado', observacao: 'corrigido' }, AGORA, daPlanilha.id);
    app = apagarPatrimonio(app, app.patrimonio[0]!.mes, AGORA);
    arquivo = exportarPlanilha(MODELO, app, { app, edicaoOrcamento: metas, exportadoEm: AGORA });
  });

  it('o arquivo continua íntegro para o Excel (aba muito oculta, tipos, relacionamentos e app.xml)', () => {
    const z = unzipSync(arquivo);
    const livro = strFromU8(z['xl/workbook.xml']!);
    const aba = /<sheet name="_painel" sheetId="(\d+)" state="veryHidden" r:id="(rId\d+)"\/>/.exec(livro);
    expect(aba).not.toBeNull();
    // sheetId e rId novos, sem repetir os do modelo.
    const sheetIds = [...livro.matchAll(/sheetId="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(sheetIds).size).toBe(sheetIds.length);
    const rels = strFromU8(z['xl/_rels/workbook.xml.rels']!);
    const ids = [...rels.matchAll(/Id="(rId\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const alvo = new RegExp(`Id="${aba![2]}"[^>]*Target="(worksheets/sheet\\d+\\.xml)"`).exec(rels)![1]!;
    expect(z[`xl/${alvo}`]).toBeDefined();
    expect(strFromU8(z['[Content_Types].xml']!)).toContain(`PartName="/xl/${alvo}"`);
    const appXml = strFromU8(z['docProps/app.xml']!);
    expect(appXml).toContain('<vt:i4>7</vt:i4>');
    expect(appXml).toContain('<vt:vector size="7" baseType="lpstr">');
    expect(appXml).toContain('<vt:lpstr>_painel</vt:lpstr>');
    // Cada célula cabe no limite do Excel.
    const xmlAba = strFromU8(z[`xl/${alvo}`]!);
    for (const m of xmlAba.matchAll(/<t>([^<]*)<\/t>/g)) expect(m[1]!.length).toBeLessThanOrEqual(32767);
    // As abas visíveis são as mesmas de antes.
    const lido = XLSX.read(arquivo, { type: 'array' });
    expect(lido.SheetNames).toEqual(['Entrada', 'Mensal', 'Orçamento', 'Patrimônio', 'Descrição das despesas', 'Detalhamento', '_painel']);
    expect(lido.Workbook!.Sheets![6]!.Hidden).toBe(2);
  });

  it('a leitura devolve a cópia completa e restaurar dá exatamente o mesmo estado', () => {
    const lido = lerPlanilha(arquivo, 'backup.xlsx');
    expect(lido.backup).toBeDefined();
    expect(lido.backupDesatualizado).toBeUndefined();
    expect(lido.backup!.exportadoEm).toBe(AGORA);
    expect(lido.backup!.edicaoOrcamento).toEqual(metas);
    expect(restaurarBackup(lido.backup!.app, DEPOIS)).toEqual({ ...app, alteradoEm: DEPOIS });
  });

  it('mesclar o próprio backup não duplica nada (pelos ids)', () => {
    const lido = lerPlanilha(arquivo, 'backup.xlsx');
    const n = app.lancamentos.length;
    const { dados, mescla } = mesclarImportacao(app, lido, DEPOIS);
    expect(mescla).toMatchObject({ mescladoPorId: true, lancamentosNovos: 0, lancamentosJaNoApp: n });
    expect(dados.lancamentos).toHaveLength(n);
    // Sem a cópia (planilha comum), a impressão digital duplicaria o criado e o corrigido.
    const { backup: _b, ...comoPlanilha } = lido;
    expect(mesclarImportacao(app, comoPlanilha, DEPOIS).dados.lancamentos).toHaveLength(n + 2);
  });

  it('mesclar o backup num app que perdeu dados traz de volta só o que falta', () => {
    const lido = lerPlanilha(arquivo, 'backup.xlsx');
    const menos = { ...app, lancamentos: app.lancamentos.filter((l) => l.id !== 'A-novo') };
    const { dados, mescla } = mesclarImportacao(menos, lido, DEPOIS);
    expect(mescla.lancamentosNovos).toBe(1);
    expect(dados.lancamentos.find((l) => l.id === 'A-novo')).toMatchObject({ valorCentavos: 4321 });
  });

  it('backup mudado no Excel depois de exportado: a cópia oculta é descartada', () => {
    const z = abrirXlsx(arquivo);
    const caminho = caminhoDaAba(z, 'Entrada');
    const aba = new AbaXml(lerXml(z, caminho));
    aba.definir('B3', { numero: 999.99 });
    gravarXml(z, caminho, aba.toString());
    const lido = lerPlanilha(fecharXlsx(z), 'editado.xlsx');
    expect(lido.backup).toBeUndefined();
    expect(lido.backupDesatualizado).toBe(true);
    expect(lido.lancamentos.some((l) => l.valorCentavos === 99999)).toBe(true);
  });

  it('sem extras, o backup é como antes (sem aba oculta)', () => {
    const simples = exportarPlanilha(MODELO, app);
    expect(XLSX.read(simples, { type: 'array' }).SheetNames).not.toContain(ABA_BACKUP);
    expect(lerPlanilha(simples, 's.xlsx').backup).toBeUndefined();
  });
});
