// Mescla com um arquivo editado no Excel: linhas que sumiram, correções,
// categorias alteradas, contas renomeadas e meses apagados no app.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  apagarPatrimonio,
  mesclarImportacao,
  removerLancamentos,
  salvarLancamento,
  salvarPatrimonio,
} from '../../src/data/edicao';
import { exportarPlanilha } from '../../src/data/exportarPlanilha';
import { lerPlanilha } from '../../src/data/lerPlanilha';
import type { ContaPatrimonio, DadosApp, DadosImportados, ResumoImportacao, SnapshotPatrimonio } from '../../src/data/tipos';
import { AbaXml, abrirXlsx, caminhoDaAba, fecharXlsx, gravarXml, lerXml } from '../../src/data/xlsx-xml';
import { gerarDadosFalsos } from '../../scripts/lib/dados-falsos';
import { preencherModelo } from '../../scripts/lib/preencher-modelo';
import { basePequena, c } from '../metrics/auxiliar';

const AGORA = '2026-12-16T10:00:00.000Z';
const RESUMO: ResumoImportacao = { arquivo: 'x.xlsx', importadoEm: AGORA, periodo: null, nLancamentos: 0, nCategorias: 0, nLinhasVazias: 0, avisos: [] };
const CONTAS: ContaPatrimonio[] = [
  { chave: 'banco', nome: 'Banco', moeda: 'BRL', ordem: 0 },
  { chave: 'exterior', nome: 'Exterior', moeda: 'USD', ordem: 1 },
];
const snap = (mes: string, banco: number): SnapshotPatrimonio => ({
  linha: 5, mes, saldosCentavos: { banco: c(banco), exterior: 0 }, cotacaoUsd: 5, riquezaCentavos: c(banco),
});
function planilha(itens: Parameters<typeof basePequena>[0], patrimonio: SnapshotPatrimonio[] = []): DadosImportados {
  return { ...basePequena(itens), contas: CONTAS, patrimonio, orcamento: null, resumo: RESUMO };
}

describe('linhas que sumiram do arquivo e correções', () => {
  const v1 = planilha([['2026-01-05', 5000, 'Salário'], ['2026-01-10', 2000, 'Aluguel'], ['2026-01-12', 300, 'Supermercado'], ['2026-01-13', 50, 'Supermercado']]);
  const inicial = mesclarImportacao(null, v1, AGORA).dados;

  it('lista o que sumiu (sem apagar) e aponta a correção provável', () => {
    // No Excel: apagou o mercado de 13/01 e corrigiu o aluguel de 2000 para 2100.
    const v2 = planilha([['2026-01-05', 5000, 'Salário'], ['2026-01-10', 2100, 'Aluguel'], ['2026-01-12', 300, 'Supermercado']]);
    const { dados, mescla } = mesclarImportacao(inicial, v2, AGORA);
    expect(mescla.lancamentosNovos).toBe(1);
    expect(mescla.sumiramDoArquivo.map((l) => [l.data, l.valorCentavos])).toEqual([['2026-01-10', c(2000)], ['2026-01-13', c(50)]]);
    expect(mescla.possiveisCorrecoes).toHaveLength(1);
    expect(mescla.possiveisCorrecoes[0]!.antigo.valorCentavos).toBe(c(2000));
    expect(mescla.possiveisCorrecoes[0]!.novo.valorCentavos).toBe(c(2100));
    // Nada é apagado sozinho: o antigo e o novo estão no app.
    expect(dados.lancamentos).toHaveLength(5);

    // "Remover versões antigas": some e não volta numa nova importação.
    const limpo = removerLancamentos(dados, mescla.sumiramDoArquivo.map((l) => l.id), AGORA);
    expect(limpo.lancamentos.map((l) => l.valorCentavos)).toEqual([c(5000), c(2100), c(300)]);
    const outra = mesclarImportacao(limpo, v1, AGORA);
    expect(outra.mescla.lancamentosNovos).toBe(0);
    expect(outra.mescla.lancamentosIgnorados).toBe(2);
  });

  it('lançamento editado no app não aparece como "sumiu"', () => {
    const aluguel = inicial.lancamentos.find((l) => l.fluxo === 'Aluguel')!;
    const d = salvarLancamento(inicial, { data: aluguel.data, valorCentavos: c(1999), fluxo: 'Aluguel', observacao: '' }, AGORA, aluguel.id);
    const v2 = planilha([['2026-01-05', 5000, 'Salário'], ['2026-01-12', 300, 'Supermercado'], ['2026-01-13', 50, 'Supermercado']]);
    expect(mesclarImportacao(d, v2, AGORA).mescla.sumiramDoArquivo).toEqual([]);
  });
});

describe('categorias da planilha seguem o arquivo', () => {
  it('atualiza tipo/classificação/descrição e reclassifica; as criadas no app ficam', () => {
    const v1 = planilha([['2026-01-12', 300, 'Supermercado']]);
    const inicial = mesclarImportacao(null, v1, AGORA).dados;
    const v2 = planilha([['2026-01-12', 300, 'Supermercado']]);
    v2.categorias = v2.categorias.map((x) => (x.chave === 'supermercado' ? { ...x, tipoChave: 'lazer', tipoNome: 'Lazer', descricao: 'mudou' } : x));
    const { dados, mescla } = mesclarImportacao(inicial, v2, AGORA);
    expect(mescla.categoriasAlteradas).toEqual(['Supermercado']);
    expect(dados.categorias.find((x) => x.chave === 'supermercado')).toMatchObject({ tipoChave: 'lazer', descricao: 'mudou' });
    expect(dados.lancamentos[0]!.tipoChave).toBe('lazer');

    const comApp = { ...inicial, categorias: inicial.categorias.map((x) => (x.chave === 'supermercado' ? { ...x, criadaNoApp: true } : x)) };
    expect(mesclarImportacao(comApp, v2, AGORA).mescla.categoriasAlteradas).toEqual([]);
  });
});

describe('meses do patrimônio apagados no app', () => {
  it('não voltam ao reimportar; salvar de novo tira a lápide', () => {
    const v1 = planilha([], [snap('2026-01', 10000), snap('2026-02', 11000)]);
    const inicial = mesclarImportacao(null, v1, AGORA).dados;
    const sem = apagarPatrimonio(inicial, '2026-01', AGORA);
    expect(sem.mesesIgnorados).toEqual(['2026-01']);
    const { dados, mescla } = mesclarImportacao(sem, v1, AGORA);
    expect(dados.patrimonio.map((s) => s.mes)).toEqual(['2026-02']);
    expect(mescla.mesesPatrimonioIgnorados).toBe(1);
    const deNovo = salvarPatrimonio(dados, '2026-01', { banco: c(9000) }, 5, AGORA);
    expect(deNovo.mesesIgnorados).toBeUndefined();
  });
});

describe('números inválidos', () => {
  const inicial = mesclarImportacao(null, planilha([], [snap('2026-01', 10000)]), AGORA).dados;
  it('salvarPatrimonio recusa NaN/Infinity e arredonda os centavos', () => {
    expect(() => salvarPatrimonio(inicial, '2026-02', { banco: Number.NaN }, 5, AGORA)).toThrow('Saldo inválido');
    expect(() => salvarPatrimonio(inicial, '2026-02', { banco: Number.POSITIVE_INFINITY }, 5, AGORA)).toThrow();
    expect(() => salvarPatrimonio(inicial, '2026-02', { banco: 1 }, Number.POSITIVE_INFINITY, AGORA)).toThrow('cotação');
    const d = salvarPatrimonio(inicial, '2026-02', { banco: 100.6 }, 5, AGORA);
    expect(d.patrimonio.find((s) => s.mes === '2026-02')!.saldosCentavos.banco).toBe(101);
  });
  it('salvarLancamento recusa NaN/Infinity e valor que arredonda para zero', () => {
    const base = { data: '2026-01-05', fluxo: 'Supermercado', observacao: '' };
    expect(() => salvarLancamento(inicial, { ...base, valorCentavos: Number.NaN }, AGORA)).toThrow();
    expect(() => salvarLancamento(inicial, { ...base, valorCentavos: Number.NEGATIVE_INFINITY }, AGORA)).toThrow();
    expect(() => salvarLancamento(inicial, { ...base, valorCentavos: 0.4 }, AGORA)).toThrow();
    const d = salvarLancamento(inicial, { ...base, valorCentavos: 12.6 }, AGORA, undefined, () => 'A-1');
    expect(d.lancamentos.find((l) => l.id === 'A-1')!.valorCentavos).toBe(13);
  });
});

describe('conta renomeada no Excel (modelo real)', () => {
  const MODELO = new Uint8Array(readFileSync('dados/ControleFinanceiro_VR.xlsx'));
  let app: DadosApp;
  beforeAll(() => {
    const falsa = lerPlanilha(preencherModelo(MODELO, gerarDadosFalsos({ fim: '2026-12', semente: 42 })), 'f.xlsx');
    app = mesclarImportacao(null, falsa, AGORA).dados;
  });

  /** Exporta o app, troca o nome de "Banco 1" no cabeçalho do Patrimônio e lê de novo. */
  function renomearNoExcel(d: DadosApp): DadosImportados {
    const z = abrirXlsx(exportarPlanilha(MODELO, d));
    const caminho = caminhoDaAba(z, 'Patrimônio');
    const aba = new AbaXml(lerXml(z, caminho));
    aba.definir('B4', { texto: 'Nubank' });
    gravarXml(z, caminho, aba.toString());
    return lerPlanilha(fecharXlsx(z), 'renomeado.xlsx');
  }

  it('o nome do arquivo vence e o backup continua funcionando', () => {
    const { dados, mescla } = mesclarImportacao(app, renomearNoExcel(app), AGORA);
    expect(mescla.contasRemovidas).toEqual(['Banco 1']);
    expect(dados.contas.map((x) => x.nome)).toEqual(['Nubank', 'Banco 2', 'Papel moeda', 'Corretora X', 'Inter', 'Exterior']);
    expect(dados.contas.filter((x) => x.moeda === 'BRL')).toHaveLength(5);
    expect(() => exportarPlanilha(MODELO, dados)).not.toThrow();
    // A riqueza não muda: só o nome da conta.
    expect(dados.patrimonio.map((s) => s.riquezaCentavos)).toEqual(app.patrimonio.map((s) => s.riquezaCentavos));
  });

  it('se um mês editado no app ainda usa a conta antiga, ela fica', () => {
    const ultimo = app.patrimonio.at(-1)!;
    const editado = salvarPatrimonio(app, '2027-01', { ...ultimo.saldosCentavos }, 5, AGORA);
    const { dados, mescla } = mesclarImportacao(editado, renomearNoExcel(app), AGORA);
    expect(mescla.contasRemovidas).toEqual([]);
    expect(dados.contas.map((x) => x.nome)).toContain('Banco 1');
  });
});

describe('sistema de datas 1904', () => {
  function livro(data1904: boolean): Uint8Array {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['nº', 'Fluxo', 'Descrição', 'Tipo de fluxo', 'Classficação'],
      [1, 'Supermercado', '', 'Necessidades básicas', 'Despesa'],
    ]), 'Descrição das despesas');
    // 01/08/2023 = 45139 no sistema 1900 = 43677 no sistema 1904.
    const serial = data1904 ? 45139 - 1462 : 45139;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Data', 'Valor (R$)', 'Fluxo', 'Observação'],
      [serial, 10, 'Supermercado', ''],
    ]), 'Entrada');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Mês', 'Banco', 'Exterior', 'Cotação US$', 'Riqueza'],
      [serial, 100, 0, 5, null],
    ]), 'Patrimônio');
    wb.Workbook = { WBProps: { date1904: data1904 } };
    return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  }

  it('soma 1462 dias quando o arquivo usa 1904', () => {
    for (const d1904 of [false, true]) {
      const lido = lerPlanilha(livro(d1904), 'x.xlsx');
      expect(lido.lancamentos[0]!.data, String(d1904)).toBe('2023-08-01');
      expect(lido.patrimonio[0]!.mes).toBe('2023-08');
    }
  });
});
