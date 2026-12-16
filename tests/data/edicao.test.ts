// Testes da edição no app e da mescla com a planilha.
import { describe, expect, it } from 'vitest';
import {
  apagarLancamento,
  backupPendente,
  apagarPatrimonio,
  categoriasFrequentes,
  criarCategoria,
  impressoes,
  mesclarImportacao,
  migrar,
  salvarLancamento,
  salvarPatrimonio,
  saldosSugeridos,
  validarLancamento,
} from '../../src/data/edicao';
import type { ContaPatrimonio, DadosApp, DadosImportados, ResumoImportacao, SnapshotPatrimonio } from '../../src/data/tipos';
import { basePequena, c } from '../metrics/auxiliar';

const AGORA = '2026-12-16T10:00:00.000Z';
const RESUMO: ResumoImportacao = { arquivo: 'x.xlsx', importadoEm: AGORA, periodo: null, nLancamentos: 0, nCategorias: 0, nLinhasVazias: 0, avisos: [] };
const CONTAS: ContaPatrimonio[] = [
  { chave: 'banco', nome: 'Banco', moeda: 'BRL', ordem: 0 },
  { chave: 'exterior', nome: 'Exterior', moeda: 'USD', ordem: 1 },
];
const snap = (mes: string, banco: number, extra: Partial<SnapshotPatrimonio> = {}): SnapshotPatrimonio => ({
  linha: 5, mes, saldosCentavos: { banco: c(banco), exterior: 0 }, cotacaoUsd: 5, riquezaCentavos: banco ? c(banco) : null, ...extra,
});

/** "Planilha" importada a partir de itens [data, reais, fluxo, obs?]. */
function planilha(itens: Parameters<typeof basePequena>[0], patrimonio: SnapshotPatrimonio[] = []): DadosImportados {
  const b = basePequena(itens);
  return { ...b, contas: CONTAS, patrimonio, orcamento: null, resumo: RESUMO };
}
let n = 0;
const ids = () => `A-${++n}`;

describe('impressões digitais', () => {
  it('lançamentos idênticos recebem números de ocorrência diferentes', () => {
    const p = planilha([['2026-01-05', 10, 'Supermercado'], ['2026-01-05', 10, 'Supermercado'], ['2026-01-06', 10, 'Supermercado']]);
    const imp = impressoes(p.lancamentos);
    expect(imp[0]).toBe('2026-01-05|1000|supermercado|#1');
    expect(imp[1]).toBe('2026-01-05|1000|supermercado|#2');
    expect(new Set(imp).size).toBe(3);
  });

  it('migra dados antigos (só importados) para o formato do app', () => {
    const p = planilha([['2026-01-05', 10, 'Supermercado']]);
    const m = migrar(p);
    expect(m.versao).toBe(2);
    expect(m.lancamentos[0]!.origem).toBe('2026-01-05|1000|supermercado|#1');
    expect(migrar(m)).toBe(m);
  });
});

describe('mescla da importação', () => {
  const primeira = planilha(
    [['2026-01-05', 5000, 'Salário'], ['2026-01-10', 2000, 'Aluguel'], ['2026-01-12', 300, 'Supermercado']],
    [snap('2026-01', 10000), snap('2026-02', 12000)],
  );
  const { dados: inicial, mescla: m1 } = mesclarImportacao(null, primeira, AGORA);

  it('primeira importação traz tudo', () => {
    expect(m1).toMatchObject({ primeiraImportacao: true, lancamentosNovos: 3 });
    expect(inicial.lancamentos.every((l) => l.origem && l.id.startsWith('P:'))).toBe(true);
  });

  it('reimportar a mesma planilha não duplica nada', () => {
    const { dados, mescla } = mesclarImportacao(inicial, primeira, AGORA);
    expect(mescla).toMatchObject({ lancamentosNovos: 0, lancamentosJaNoApp: 3 });
    expect(dados.lancamentos).toHaveLength(3);
  });

  it('mantém o que foi criado, editado e apagado no app; traz só o novo', () => {
    let d = salvarLancamento(inicial, { data: '2026-01-20', valorCentavos: c(80), fluxo: 'Supermercado', observacao: 'feira' }, AGORA, undefined, ids);
    const aluguel = d.lancamentos.find((l) => l.fluxo === 'Aluguel')!;
    d = salvarLancamento(d, { data: aluguel.data, valorCentavos: c(2100), fluxo: 'Aluguel', observacao: 'corrigido' }, AGORA, aluguel.id);
    const mercado = d.lancamentos.find((l) => l.fluxo === 'Supermercado' && l.origem)!;
    d = apagarLancamento(d, mercado.id, AGORA);

    // A planilha ganhou um lançamento novo em fevereiro.
    const segunda = planilha([...[['2026-01-05', 5000, 'Salário'], ['2026-01-10', 2000, 'Aluguel'], ['2026-01-12', 300, 'Supermercado']] as const, ['2026-02-05', 5000, 'Salário']] as never);
    const { dados, mescla } = mesclarImportacao(d, segunda, AGORA);
    expect(mescla).toMatchObject({ lancamentosNovos: 1, lancamentosJaNoApp: 2, lancamentosIgnorados: 1 });
    expect(dados.lancamentos.map((l) => [l.data, l.valorCentavos / 100, l.fluxo])).toEqual([
      ['2026-01-05', 5000, 'Salário'],
      ['2026-01-10', 2100, 'Aluguel'],        // editado no app (não volta o original)
      ['2026-01-20', 80, 'Supermercado'],     // criado no app
      ['2026-02-05', 5000, 'Salário'],        // novo da planilha
    ]);                                       // o supermercado apagado não voltou
  });

  it('patrimônio: mês editado no app vence; os outros a planilha atualiza', () => {
    let d = salvarPatrimonio(inicial, '2026-02', { banco: c(15000), exterior: c(100) }, 5.5, AGORA);
    const nova = planilha([], [snap('2026-01', 11000), snap('2026-02', 99999), snap('2026-03', 13000)]);
    const { dados, mescla } = mesclarImportacao(d, nova, AGORA);
    expect(mescla).toMatchObject({ mesesPatrimonioNovos: 1, mesesPatrimonioAtualizados: 1, mesesPatrimonioMantidos: 1 });
    expect(dados.patrimonio.map((s) => [s.mes, s.riquezaCentavos])).toEqual([
      ['2026-01', c(11000)],
      ['2026-02', c(15000 + 550)], // 15.000 + US$ 100 × 5,5
      ['2026-03', c(13000)],
    ]);
  });

  it('categorias novas da planilha entram e reclassificam lançamentos "Sem categoria"', () => {
    const d = salvarLancamento(inicial, { data: '2026-01-21', valorCentavos: c(40), fluxo: 'Supermercado', observacao: '' }, AGORA, undefined, ids);
    const comPet = planilha([['2026-01-22', 90, 'Pet shop']]);
    comPet.categorias = [...comPet.categorias, { ...comPet.categorias[1]!, chave: 'pet shop', nome: 'Pet shop', ordem: 99 }];
    comPet.lancamentos = comPet.lancamentos.map((l) => ({ ...l }));
    const { dados, mescla } = mesclarImportacao(d, comPet, AGORA);
    expect(mescla.categoriasNovas).toEqual(['Pet shop']);
    const pet = dados.lancamentos.find((l) => l.fluxo === 'Pet shop')!;
    expect(pet.categoriaChave).toBe('pet shop');
  });
});

describe('lançamentos no app', () => {
  const { dados: inicial } = mesclarImportacao(null, planilha([['2026-01-05', 5000, 'Salário']]), AGORA);

  it('cria com a classificação da categoria e marca a alteração', () => {
    const d = salvarLancamento(inicial, { data: '2026-01-07', valorCentavos: c(55.9), fluxo: 'assinaturas mensais', observacao: ' Netflix ' }, AGORA, undefined, () => 'A-x');
    const l = d.lancamentos.find((x) => x.id === 'A-x')!;
    expect(l).toMatchObject({ linha: 0, mes: '2026-01', fluxo: 'Assinaturas Mensais', classificacao: 'Despesa', tipoChave: 'lazer', observacao: 'Netflix' });
    expect(d.alteradoEm).toBe(AGORA);
  });

  it('valida data, valor e categoria', () => {
    expect(validarLancamento({ data: '', valorCentavos: 0, fluxo: 'Nada', observacao: '' }, inicial.categorias)).toEqual([
      'Informe uma data válida.',
      'Informe um valor diferente de zero.',
      'A categoria "Nada" não existe.',
    ]);
    expect(() => salvarLancamento(inicial, { data: '2026-01-01', valorCentavos: 0, fluxo: 'Aluguel', observacao: '' }, AGORA)).toThrow();
  });

  it('valor negativo (estorno) é aceito', () => {
    const d = salvarLancamento(inicial, { data: '2026-01-08', valorCentavos: c(-20), fluxo: 'Supermercado', observacao: 'estorno' }, AGORA, undefined, ids);
    expect(d.lancamentos.some((l) => l.valorCentavos === c(-20))).toBe(true);
  });

  it('apagar lançamento criado no app não cria "ignorado"', () => {
    const d = salvarLancamento(inicial, { data: '2026-01-08', valorCentavos: c(20), fluxo: 'Supermercado', observacao: '' }, AGORA, undefined, () => 'A-apagar');
    const sem = apagarLancamento(d, 'A-apagar', AGORA);
    expect(sem.lancamentos).toHaveLength(1);
    expect(sem.ignorados).toEqual([]);
  });

  it('categorias frequentes = as mais usadas recentemente', () => {
    let d = inicial;
    for (const f of ['Supermercado', 'Supermercado', 'Aluguel']) {
      d = salvarLancamento(d, { data: '2026-01-09', valorCentavos: c(10), fluxo: f, observacao: '' }, AGORA, undefined, ids);
    }
    expect(categoriasFrequentes(d, 2).map((x) => x.nome)).toEqual(['Supermercado', 'Aluguel']);
  });
});

describe('categorias criadas no app', () => {
  const { dados: inicial } = mesclarImportacao(null, planilha([['2026-01-05', 90, 'Pet shop']]), AGORA);

  it('cria dentro de um tipo existente e reclassifica lançamentos com esse Fluxo', () => {
    expect(inicial.lancamentos[0]!.classificacao).toBe('Sem categoria');
    const d = criarCategoria(inicial, 'Pet shop', 'necessidades básicas', AGORA);
    const cat = d.categorias.find((x) => x.chave === 'pet shop')!;
    expect(cat).toMatchObject({ tipoNome: 'Necessidades básicas', classificacao: 'Despesa', criadaNoApp: true });
    // Fica logo depois da última do mesmo tipo.
    const i = d.categorias.indexOf(cat);
    expect(d.categorias[i - 1]!.tipoChave).toBe('necessidades básicas');
    expect(d.lancamentos[0]!.classificacao).toBe('Despesa');
  });

  it('não deixa duplicar nem criar em tipo inexistente', () => {
    expect(() => criarCategoria(inicial, 'aluguel', 'necessidades básicas', AGORA)).toThrow('Já existe');
    expect(() => criarCategoria(inicial, 'Viagem', 'tipo que não existe', AGORA)).toThrow();
  });
});

describe('patrimônio no app', () => {
  const { dados: inicial } = mesclarImportacao(null, planilha([], [snap('2026-01', 10000)]), AGORA);

  it('riqueza = R$ + US$ × cotação; tudo zero em R$ = sem dado', () => {
    const d = salvarPatrimonio(inicial, '2026-02', { banco: c(11000), exterior: c(200) }, 5, AGORA);
    expect(d.patrimonio.find((s) => s.mes === '2026-02')).toMatchObject({ riquezaCentavos: c(12000), editadoNoApp: true });
    const vazio = salvarPatrimonio(inicial, '2026-03', { banco: 0, exterior: c(200) }, 5, AGORA);
    expect(vazio.patrimonio.find((s) => s.mes === '2026-03')!.riquezaCentavos).toBeNull();
  });

  it('sugere os saldos do último mês para facilitar', () => {
    const s = saldosSugeridos(inicial, '2026-02');
    expect(s).toMatchObject({ existe: false, cotacao: 5 });
    expect(s.saldos.banco).toBe(c(10000));
    expect(saldosSugeridos(inicial, '2026-01').existe).toBe(true);
    // Mês que existe mas está zerado ("sem dado") também puxa o anterior.
    const comZerado = salvarPatrimonio(inicial, '2026-02', { banco: 0, exterior: 0 }, null, AGORA);
    expect(saldosSugeridos(comZerado, '2026-02')).toMatchObject({ existe: false, saldos: { banco: c(10000) } });
  });

  it('apaga um mês', () => {
    expect(apagarPatrimonio(inicial, '2026-01', AGORA).patrimonio).toEqual([]);
  });

  it('rejeita cotação inválida', () => {
    expect(() => salvarPatrimonio(inicial, '2026-02', { banco: 1 }, 0, AGORA)).toThrow();
  });
});

describe('lembrete de backup', () => {
  it('só lembra com alterações sem backup há mais de 7 dias', () => {
    const hoje = '2026-12-16T10:00:00.000Z';
    expect(backupPendente({ alteradoEm: null, ultimoBackup: null }, hoje)).toBe(false);
    expect(backupPendente({ alteradoEm: '2026-12-14T10:00:00.000Z', ultimoBackup: null }, hoje)).toBe(false);
    expect(backupPendente({ alteradoEm: '2026-12-01T10:00:00.000Z', ultimoBackup: null }, hoje)).toBe(true);
    // Backup em dia (feito depois da última alteração).
    expect(backupPendente({ alteradoEm: '2026-11-01T10:00:00.000Z', ultimoBackup: '2026-11-02T10:00:00.000Z' }, hoje)).toBe(false);
    // Alterou ontem, mas o último backup é de mais de 7 dias atrás.
    expect(backupPendente({ alteradoEm: '2026-12-15T10:00:00.000Z', ultimoBackup: '2026-12-01T10:00:00.000Z' }, hoje)).toBe(true);
  });
});

// Garante que o tipo DadosApp é usado (ajuda o editor a achar este teste).
export type _ = DadosApp;
