// Testes de integração: arquivos .xlsx de verdade passando pelo leitor.
// - o modelo vazio de dados/ (estrutura real da planilha);
// - a planilha falsa gerada em memória a partir dele (sem cache de fórmulas).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { abaParaMatriz, lerPlanilha } from '../../src/data/lerPlanilha';
import type { DadosImportados } from '../../src/data/tipos';
import { gerarDadosFalsos, type DadosFalsos } from '../../scripts/lib/dados-falsos';
import { preencherModelo } from '../../scripts/lib/preencher-modelo';

const MODELO = readFileSync('dados/ControleFinanceiro_VR.xlsx');
const AGORA = new Date('2026-12-16T12:00:00Z');

describe('modelo vazio (dados/ControleFinanceiro_VR.xlsx)', () => {
  const dados = lerPlanilha(MODELO, 'modelo.xlsx', AGORA);

  it('lê as 35 categorias da TabDespesas', () => {
    expect(dados.categorias).toHaveLength(35);
    const tipos = new Set(dados.categorias.map((c) => c.tipoChave));
    expect([...tipos]).toEqual([
      'necessidades básicas', 'lazer', 'educação', 'longo prazo', 'investimentos', 'receitas',
    ]);
    expect(dados.categorias.find((c) => c.nome === 'Longo prazo')!.classificacao).toBe('Despesa Futura');
  });

  it('não tem lançamentos e ignora as 1498 linhas pré-formatadas sem avisos', () => {
    expect(dados.lancamentos).toHaveLength(0);
    expect(dados.resumo.nLinhasVazias).toBe(1498);
    expect(dados.resumo.avisos).toEqual([]);
    expect(dados.resumo.periodo).toBeNull();
  });

  it('lê o orçamento padrão', () => {
    expect(dados.orcamento).toMatchObject({
      percentuais: {
        'necessidades básicas': 0.55, investimentos: 0.15, 'longo prazo': 0.1, educação: 0.1, lazer: 0.1,
      },
      rendaPrevistaCentavos: 1_000_000,
      dividasCentavos: 0,
    });
  });

  it('lê as contas do patrimônio; meses zerados ficam "sem dado"', () => {
    expect(dados.contas.map((c) => c.nome)).toEqual([
      'Banco 1', 'Banco 2', 'Papel moeda', 'Corretora X', 'Inter', 'Exterior',
    ]);
    expect(dados.contas.find((c) => c.nome === 'Exterior')!.moeda).toBe('USD');
    expect(dados.patrimonio).toHaveLength(19);
    expect(dados.patrimonio.every((p) => p.riquezaCentavos === null)).toBe(true);
  });
});

describe('planilha falsa (gerada a partir do modelo)', () => {
  let falsos: DadosFalsos;
  let dados: DadosImportados;

  beforeAll(() => {
    falsos = gerarDadosFalsos({ fim: '2026-12', semente: 42 });
    const bytes = preencherModelo(MODELO, falsos, { rendaPrevista: 9000 });
    dados = lerPlanilha(bytes, 'falsa.xlsx', AGORA);
  });

  it('é determinística', () => {
    expect(gerarDadosFalsos({ fim: '2026-12', semente: 42 })).toEqual(falsos);
    expect(gerarDadosFalsos({ fim: '2026-12', semente: 7 })).not.toEqual(falsos);
  });

  it('lê todos os lançamentos gravados, com 24 meses', () => {
    expect(dados.lancamentos).toHaveLength(falsos.lancamentos.length);
    const datas = falsos.lancamentos.map((l) => l.data).sort();
    expect(dados.resumo.periodo).toEqual({ inicio: datas[0], fim: datas.at(-1) });
    expect(datas[0]!.startsWith('2025-01')).toBe(true);
    expect(new Set(dados.lancamentos.map((l) => l.mes)).size).toBe(24);
  });

  it('só avisa a categoria inexistente ("Pet shop")', () => {
    expect(dados.resumo.avisos).toHaveLength(1);
    expect(dados.resumo.avisos[0]).toMatchObject({ tipo: 'categoria_desconhecida', aba: 'Entrada' });
    expect(dados.resumo.avisos[0]!.mensagem).toContain('Pet shop');
  });

  it('o total de cada mês bate com o que foi gerado (mesmo sem cache de fórmulas)', () => {
    const somar = (lista: { mes: string; v: number }[]) => {
      const r: Record<string, number> = {};
      for (const { mes, v } of lista) r[mes] = (r[mes] ?? 0) + v;
      return r;
    };
    const esperado = somar(falsos.lancamentos.map((l) => ({ mes: l.data.slice(0, 7), v: l.valorCentavos })));
    const lido = somar(dados.lancamentos.map((l) => ({ mes: l.mes, v: l.valorCentavos })));
    expect(lido).toEqual(esperado);
  });

  it('recalcula tipo e classificação pela TabDespesas', () => {
    const porFluxo = (f: string) => dados.lancamentos.find((l) => l.fluxo === f)!;
    expect(porFluxo('Salário').classificacao).toBe('Receita');
    expect(porFluxo('Longo prazo').classificacao).toBe('Despesa Futura');
    expect(porFluxo('Reserva de Emergência').classificacao).toBe('Investimentos');
    expect(porFluxo('Assinaturas Mensais').tipoChave).toBe('lazer');
  });

  it('contém estornos negativos e gastos anômalos', () => {
    expect(dados.lancamentos.filter((l) => l.valorCentavos < 0)).toHaveLength(2);
    expect(dados.lancamentos.some((l) => l.observacao === 'Geladeira nova' && l.valorCentavos === 380_000)).toBe(true);
  });

  it('grava a renda prevista no orçamento', () => {
    expect(dados.orcamento!.rendaPrevistaCentavos).toBe(900_000);
  });

  it('patrimônio: 24 meses, 1 sem dado, Riqueza = R$ + US$ × cotação da linha', () => {
    expect(dados.patrimonio).toHaveLength(24);
    expect(dados.patrimonio.filter((p) => p.riquezaCentavos === null)).toHaveLength(1);
    falsos.patrimonio.forEach((f, i) => {
      const p = dados.patrimonio[i]!;
      expect(p.mes).toBe(f.mes);
      const brl = f.saldosBrl.reduce((a, b) => a + b, 0);
      const esperado = brl === 0 ? null : brl + Math.round(f.exteriorUsdCentavos * (f.cotacao ?? 0));
      expect(p.riquezaCentavos).toBe(esperado);
    });
    // Riqueza cresce no período (ignorando o mês sem dado).
    const comDado = dados.patrimonio.filter((p) => p.riquezaCentavos !== null);
    expect(comDado.at(-1)!.riquezaCentavos!).toBeGreaterThan(comDado[0]!.riquezaCentavos!);
  });
});

describe('abaParaMatriz', () => {
  it('lê linhas além da etiqueta <dimension> desatualizada', () => {
    const aba = XLSX.utils.aoa_to_sheet([['a'], ['b'], ['c'], ['d']]);
    aba['!ref'] = 'A1:A2'; // como um arquivo cujo <dimension> não foi atualizado
    expect(abaParaMatriz(aba)).toEqual([['a'], ['b'], ['c'], ['d']]);
    expect(aba['!ref']).toBe('A1:A2'); // não altera o objeto original
  });

  it('mantém o índice da linha/coluna mesmo se a aba começa em B2', () => {
    const aba: XLSX.WorkSheet = { '!ref': 'B2:B2', B2: { t: 's', v: 'x' } };
    expect(abaParaMatriz(aba)).toEqual([[null, null], [null, 'x']]);
  });
});

describe('planilha falsa no mês corrente', () => {
  it('para no dia de hoje e deixa o patrimônio do mês em aberto', () => {
    const f = gerarDadosFalsos({ fim: '2026-12', semente: 42, ateDia: 16 });
    const deDezembro = f.lancamentos.filter((l) => l.data.startsWith('2026-12'));
    expect(deDezembro.every((l) => Number(l.data.slice(8)) <= 16)).toBe(true);
    expect(f.patrimonio.at(-1)!.saldosBrl.every((v) => v === 0)).toBe(true);
  });
});
