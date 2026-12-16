// Backup em .xlsx: exportar e importar de novo tem que devolver os mesmos dados.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { criarCategoria, mesclarImportacao, salvarLancamento, salvarPatrimonio } from '../../src/data/edicao';
import { exportarPlanilha } from '../../src/data/exportarPlanilha';
import { lerPlanilha } from '../../src/data/lerPlanilha';
import type { DadosApp, DadosImportados } from '../../src/data/tipos';
import { gerarDadosFalsos } from '../../scripts/lib/dados-falsos';
import { preencherModelo } from '../../scripts/lib/preencher-modelo';

const MODELO = new Uint8Array(readFileSync('dados/ControleFinanceiro_VR.xlsx'));
const AGORA = '2026-12-16T12:00:00.000Z';

/** Só o que importa comparar (sem ids, linhas e impressões). */
function essencial(d: DadosImportados) {
  return {
    categorias: d.categorias.map((c) => [c.nome, c.tipoNome, c.classificacao, c.descricao]),
    lancamentos: d.lancamentos
      .map((l) => [l.data, l.valorCentavos, l.fluxo, l.classificacao, l.observacao].join('|'))
      .sort(),
    contas: d.contas.map((c) => [c.nome, c.moeda]),
    patrimonio: d.patrimonio.map((s) => [s.mes, s.riquezaCentavos, s.cotacaoUsd, s.saldosCentavos]),
    orcamento: d.orcamento,
  };
}

function idaEVolta(d: DadosApp): DadosImportados {
  return lerPlanilha(exportarPlanilha(MODELO, d), 'backup.xlsx', new Date(AGORA));
}

describe('backup .xlsx no modelo da planilha', () => {
  let app: DadosApp;
  // A planilha falsa tem, de propósito, um Fluxo fora da lista ("Pet shop"):
  // o backup deve trazer o mesmo aviso, nem mais nem menos.
  let avisosOriginais: string[];
  const semLinha = (d: DadosImportados) => d.resumo.avisos.map((a) => `${a.tipo}: ${a.mensagem}`);
  beforeAll(() => {
    const falsa = lerPlanilha(preencherModelo(MODELO, gerarDadosFalsos({ fim: '2026-12', semente: 42 }), { rendaPrevista: 9000 }), 'f.xlsx');
    app = mesclarImportacao(null, falsa, AGORA).dados;
    avisosOriginais = semLinha(falsa);
  });

  it('devolve os mesmos dados ao reimportar, com os mesmos avisos', () => {
    const volta = idaEVolta(app);
    expect(avisosOriginais.length).toBeGreaterThan(0);
    expect(semLinha(volta)).toEqual(avisosOriginais);
    expect(essencial(volta)).toEqual(essencial(app));
  });

  it('inclui o que foi feito no app: lançamento, categoria nova, patrimônio e metas', () => {
    let d = criarCategoria(app, 'Veterinário', 'necessidades básicas', AGORA);
    d = salvarLancamento(d, { data: '2026-12-15', valorCentavos: 12345, fluxo: 'Veterinário', observacao: 'ração & areia <gato>' }, AGORA);
    const ultimo = d.patrimonio.at(-1)!;
    d = salvarPatrimonio(d, '2027-01', { ...ultimo.saldosCentavos }, 5.4321, AGORA);
    d = { ...d, orcamento: { ...d.orcamento!, rendaPrevistaCentavos: 1_234_500, percentuais: { ...d.orcamento!.percentuais, lazer: 0.12 } } };

    const volta = idaEVolta(d);
    expect(semLinha(volta)).toEqual(avisosOriginais);
    expect(essencial(volta)).toEqual(essencial(d));
    expect(volta.lancamentos.find((l) => l.fluxo === 'Veterinário')).toMatchObject({ classificacao: 'Despesa', observacao: 'ração & areia <gato>' });
    expect(volta.patrimonio.at(-1)!.cotacaoUsd).toBe(5.4321);
  });

  it('cresce além das linhas do modelo (categorias, lançamentos e meses de patrimônio)', () => {
    let d = app;
    for (let i = 0; i < 5; i++) d = criarCategoria(d, `Extra ${i}`, 'lazer', AGORA);
    const extras = Array.from({ length: 1600 - d.lancamentos.length }, (_, i) => ({
      ...d.lancamentos[0]!, id: `A-${i}`, origem: undefined, data: '2027-02-01', valorCentavos: 100 + i, fluxo: `Extra ${i % 5}`,
    }));
    d = { ...d, lancamentos: [...d.lancamentos, ...extras] };
    // 30 meses de patrimônio (o modelo tem 19 linhas).
    for (let m = 1; m <= 12; m++) d = salvarPatrimonio(d, `2027-${String(m).padStart(2, '0')}`, { ...d.patrimonio.at(-1)!.saldosCentavos }, 5, AGORA);

    const volta = idaEVolta(d);
    expect(volta.categorias).toHaveLength(d.categorias.length);
    expect(volta.lancamentos).toHaveLength(1600);
    expect(volta.lancamentos.filter((l) => l.fluxo.startsWith('Extra')).every((l) => l.classificacao === 'Despesa')).toBe(true);
    expect(volta.patrimonio).toHaveLength(d.patrimonio.length);
    expect(semLinha(volta)).toEqual(avisosOriginais);
  });

  it('avisa se houver mais contas do que o modelo comporta', () => {
    const contas = [...app.contas, ...Array.from({ length: 5 }, (_, i) => ({ chave: `x${i}`, nome: `X${i}`, moeda: 'BRL' as const, ordem: 10 + i }))];
    expect(() => exportarPlanilha(MODELO, { ...app, contas })).toThrow('contas em R$');
  });
});
