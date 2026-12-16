// Leitura de extratos (OFX, CSV, linhas de PDF) e conferência.
import { describe, expect, it } from 'vitest';
import { adicionarLancamentos, criarConta, salvarLancamento, tiposDeFluxo } from '../../src/data/edicao';
import { chaveDescricao, ehPagamentoDeFatura, itensParaLancamentos, prepararConferencia } from '../../src/data/extrato/conciliar';
import { dividirCsv, lerCsvExtrato } from '../../src/data/extrato/csvExtrato';
import { lerExtrato } from '../../src/data/extrato/lerExtrato';
import { lerOfx } from '../../src/data/extrato/ofx';
import { lerLinhasPdf } from '../../src/data/extrato/pdfExtrato';
import { decodificarTexto } from '../../src/data/extrato/tipos';
import { lerValorExtrato } from '../../src/data/extrato/valorExtrato';
import { categoriasIniciais, dadosIniciais } from '../../src/data/modeloInicial';

const AGORA = '2026-12-16T12:00:00.000Z';
const HOJE = '2026-12-16';
const resumo = (linhas: { data: string; descricao: string; valorCentavos: number }[]) =>
  linhas.map((l) => `${l.data} ${l.valorCentavos} ${l.descricao}`);

describe('valores de extrato', () => {
  it.each([
    ['1.234,56', 123456, false],
    ['R$ 1.234,56', 123456, false],
    ['-R$ 50,00', -5000, true],
    ['R$ -50,00', -5000, true],
    ['-50.00', -5000, true],
    ['(50,00)', -5000, true],
    ['50,00-', -5000, true],
    ['50,00 D', -5000, true],
    ['50,00 C', 5000, true],
    ['+12,30', 1230, true],
  ])('%s', (texto, centavos, explicito) => {
    expect(lerValorExtrato(texto)).toEqual({ centavos, sinalExplicito: explicito });
  });
  it('recusa texto', () => {
    expect(lerValorExtrato('abc')).toBeUndefined();
    expect(lerValorExtrato('')).toBeUndefined();
  });
});

describe('OFX', () => {
  it('lê OFX 1.x (SGML) de conta, com acento em Windows-1252', () => {
    const texto = `OFXHEADER:100
DATA:OFXSGML
CHARSET:1252

<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261205120000[-3:BRT]
<TRNAMT>-45.90
<FITID>1
<MEMO>UBER *TRIP
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261201
<TRNAMT>5000,00
<NAME>SALARIO
<MEMO>SALARIO EMPRESA X &amp; Y
</STMTTRN>
<STMTTRN>
<TRNTYPE>OTHER
<DTPOSTED>20261202
<TRNAMT>0.00
<MEMO>Nada
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const r = lerOfx(texto);
    expect(resumo(r.linhas)).toEqual(['2026-12-05 -4590 UBER *TRIP', '2026-12-01 500000 SALARIO EMPRESA X & Y']);
    expect(r.ehCartao).toBe(false);
    expect(r.avisos).toEqual([]);
  });

  it('lê OFX 2.x (XML) de cartão e junta NAME + MEMO diferentes', () => {
    const texto = `<?xml version="1.0"?><OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261110</DTPOSTED><TRNAMT>-120.50</TRNAMT><NAME>MERCADO BOM</NAME><MEMO>Parcela 1/3</MEMO></STMTTRN>
</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;
    const r = lerOfx(texto);
    expect(resumo(r.linhas)).toEqual(['2026-11-10 -12050 MERCADO BOM - Parcela 1/3']);
    expect(r.ehCartao).toBe(true);
  });

  it('decodifica Windows-1252 quando não é UTF-8', () => {
    const bytes = new Uint8Array([0x50, 0x41, 0x47, 0x54, 0x4f, 0x20, 0xc1, 0x47, 0x55, 0x41]); // "PAGTO ÁGUA"
    expect(decodificarTexto(bytes)).toBe('PAGTO ÁGUA');
  });
});

describe('CSV', () => {
  it('divide respeitando aspas', () => {
    expect(dividirCsv('a;"b;c";"d ""e"""\n1;2;3', ';')).toEqual([['a', 'b;c', 'd "e"'], ['1', '2', '3']]);
  });

  it('extrato de conta do Nubank (Data,Valor,Identificador,Descrição)', () => {
    const csv = 'Data,Valor,Identificador,Descrição\n01/12/2026,5000.00,abc-1,Transferência recebida - EMPRESA\n03/12/2026,-89.90,abc-2,Compra no débito - PADARIA\n';
    const r = lerCsvExtrato(csv, 'NU_123.csv');
    expect(resumo(r.linhas)).toEqual(['2026-12-01 500000 Transferência recebida - EMPRESA', '2026-12-03 -8990 Compra no débito - PADARIA']);
    expect(r.ehCartao).toBe(false);
  });

  it('fatura do Nubank (date,category,title,amount): compras positivas viram saídas', () => {
    const csv = 'date,category,title,amount\n2026-11-28,transporte,Uber *Trip,23.45\n2026-11-30,,Pagamento recebido,-500.00\n';
    const r = lerCsvExtrato(csv, 'Nubank_2026-12.csv');
    expect(resumo(r.linhas)).toEqual(['2026-11-28 -2345 Uber *Trip', '2026-11-30 50000 Pagamento recebido']);
    expect(r.ehCartao).toBe(true);
  });

  it('extrato com ";", linhas antes do cabeçalho, saldo ignorado e coluna de saldo', () => {
    const csv = [
      'Extrato conta corrente',
      'Agência 1234 Conta 5678-9',
      '',
      'Data;Lançamento;Valor (R$);Saldo (R$)',
      '30/11/2026;SALDO ANTERIOR;;1.000,00',
      '02/12/2026;PIX ENVIADO FULANO;-1.250,00;-250,00',
      '03/12/26;"RENDIMENTO; POUPANÇA";3,21;-246,79',
      'xx;linha estranha;10,00;',
    ].join('\r\n');
    const r = lerCsvExtrato(csv);
    expect(resumo(r.linhas)).toEqual(['2026-12-02 -125000 PIX ENVIADO FULANO', '2026-12-03 321 RENDIMENTO; POUPANÇA']);
    expect(r.avisos.join(' ')).toMatch(/1 linha/);
  });

  it('colunas separadas de crédito e débito', () => {
    const csv = 'Data;Histórico;Crédito;Débito\n05/12/2026;SALARIO;3.000,00;\n06/12/2026;CONTA DE LUZ;;150,00\n';
    expect(resumo(lerCsvExtrato(csv).linhas)).toEqual(['2026-12-05 300000 SALARIO', '2026-12-06 -15000 CONTA DE LUZ']);
  });

  it('coluna D/C define o sinal', () => {
    const csv = 'Data;Descrição;Valor;D/C\n05/12/2026;Mercado;80,00;D\n06/12/2026;Estorno;10,00;C\n';
    expect(resumo(lerCsvExtrato(csv).linhas)).toEqual(['2026-12-05 -8000 Mercado', '2026-12-06 1000 Estorno']);
  });

  it('sem cabeçalho reconhecível: aviso claro', () => {
    const r = lerCsvExtrato('a;b;c\n1;2;3');
    expect(r.linhas).toEqual([]);
    expect(r.avisos[0]).toMatch(/Data.*Valor/);
  });

  it('lerExtrato escolhe o leitor pelo conteúdo', async () => {
    const csv = new TextEncoder().encode('Data;Descrição;Valor\n05/12/2026;Mercado;-80,00\n');
    const r = await lerExtrato(csv, 'extrato.csv', HOJE);
    expect(r.formato).toBe('CSV');
    expect(r.linhas).toHaveLength(1);
    const ofx = new TextEncoder().encode('OFXHEADER:100\n<OFX><STMTTRN><DTPOSTED>20261205<TRNAMT>-1.00<MEMO>X</STMTTRN></OFX>');
    expect((await lerExtrato(ofx, 'a.txt', HOJE)).formato).toBe('OFX');
  });

  it('planilha .xlsx do banco vira CSV e é lida', async () => {
    const XLSX = await import('xlsx');
    const aba = XLSX.utils.aoa_to_sheet([['Extrato'], [], ['Data', 'Descrição', 'Valor'], ['05/12/2026', 'Mercado', -80.5], ['06/12/2026', 'Salário', 3000]]);
    const livro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(livro, aba, 'Extrato');
    const bytes = new Uint8Array(XLSX.write(livro, { type: 'array', bookType: 'xlsx' }));
    const r = await lerExtrato(bytes, 'extrato.xlsx', HOJE);
    expect(resumo(r.linhas)).toEqual(['2026-12-05 -8050 Mercado', '2026-12-06 300000 Salário']);
  });
});

describe('PDF (linhas de texto)', () => {
  it('extrato de conta: sinais explícitos, coluna de saldo, data repetida e cabeçalhos ignorados', () => {
    const linhas = [
      'Banco Exemplo - Extrato de 01/12/2026 a 15/12/2026',
      'Data Descrição Valor Saldo',
      '01/12 SALDO ANTERIOR 1.000,00',
      '02/12 PIX RECEBIDO MARIA 200,00 1.200,00',
      '03/12 COMPRA CARTAO DEB MERCADO -150,35 1.049,65',
      'PAG BOLETO ENERGIA -99,90 949,75',
      '04/12 Total de saídas -250,25',
    ];
    const r = lerLinhasPdf(linhas, HOJE);
    expect(resumo(r.linhas)).toEqual([
      '2026-12-02 20000 PIX RECEBIDO MARIA',
      '2026-12-03 -15035 COMPRA CARTAO DEB MERCADO',
      '2026-12-03 -9990 PAG BOLETO ENERGIA',
    ]);
    expect(r.formato).toBe('PDF');
    expect(r.ehCartao).toBe(false);
  });

  it('fatura de cartão: valores sem sinal são gastos; "05 DEZ"; dezembro numa fatura de janeiro é do ano anterior', () => {
    const linhas = [
      'Fatura do cartão de crédito - vencimento 10/01/2027',
      'Total da fatura R$ 1.234,00',
      '28 DEZ IFOOD *RESTAURANTE 45,90',
      '02 JAN Netflix.com 55,90',
      '03 JAN Pagamento recebido 800,00',
      '05 JAN COMPRA PARCELADA 2/5 300,00',
    ];
    const r = lerLinhasPdf(linhas, '2027-01-08');
    expect(resumo(r.linhas)).toEqual([
      '2026-12-28 -4590 IFOOD *RESTAURANTE',
      '2027-01-02 -5590 Netflix.com',
      '2027-01-03 80000 Pagamento recebido',
      '2027-01-05 -30000 COMPRA PARCELADA 2/5',
    ]);
    expect(r.ehCartao).toBe(true);
  });

  it('PDF sem transações: aviso de PDF escaneado', () => {
    const r = lerLinhasPdf(['Página 1', 'Sem nada aqui'], HOJE);
    expect(r.linhas).toEqual([]);
    expect(r.avisos[0]).toMatch(/escaneado/);
  });
});

describe('conferência do extrato', () => {
  const base = () => {
    let d = dadosIniciais(AGORA);
    d = salvarLancamento(d, { data: '2026-11-05', valorCentavos: 2345, fluxo: 'Transporte', observacao: 'UBER *TRIP 1111' }, AGORA);
    d = salvarLancamento(d, { data: '2026-11-10', valorCentavos: 4000, fluxo: 'Alimentação (Gastos extras)', observacao: 'IFOOD *LOJA A' }, AGORA);
    d = salvarLancamento(d, { data: '2026-12-01', valorCentavos: 500000, fluxo: 'Salário', observacao: 'Salário' }, AGORA);
    return d;
  };

  it('chave de descrição ignora números, símbolos e acentos', () => {
    expect(chaveDescricao('UBER *TRIP 1234')).toBe('uber trip');
    expect(chaveDescricao('Pão  de Açúcar 05/12')).toBe('pao de acucar');
  });

  it('reconhece pagamento de fatura', () => {
    expect(ehPagamentoDeFatura('PAGAMENTO FATURA NUBANK')).toBe(true);
    expect(ehPagamentoDeFatura('Pgto Fat Cartao Itau')).toBe(true);
    expect(ehPagamentoDeFatura('Pagamento recebido')).toBe(true);
    expect(ehPagamentoDeFatura('PAGAMENTO DE BOLETO')).toBe(false);
  });

  it('sugere pelo histórico, usa "Outros" do lado certo, desmarca fatura e repetida', () => {
    const d = base();
    const itens = prepararConferencia(
      [
        { data: '2026-12-03', descricao: 'Uber *Trip 9876', valorCentavos: -1890 },
        { data: '2026-12-04', descricao: 'IFOOD *LOJA B', valorCentavos: -3000 },
        { data: '2026-12-05', descricao: 'LOJA NOVA', valorCentavos: -1000 },
        { data: '2026-12-06', descricao: 'PIX RECEBIDO JOAO', valorCentavos: 15000 },
        { data: '2026-12-07', descricao: 'PAGAMENTO FATURA', valorCentavos: -80000 },
        { data: '2026-12-02', descricao: 'CRED SALARIO', valorCentavos: 500000 }, // já lançado em 01/12
      ],
      d.categorias,
      d.lancamentos,
    );
    expect(itens.map((i) => [i.categoriaChave, i.sugestao, i.marcada, i.desmarcada ?? ''])).toEqual([
      ['transporte', 'historico', true, ''],
      ['alimentação (gastos extras)', 'historico', true, ''],
      ['outros (necessidades básicas)', 'padrao', true, ''],
      ['outros (renda)', 'padrao', true, ''],
      ['cartão de crédito', 'fatura', false, 'fatura'],
      ['outros (renda)', 'padrao', false, 'repetida'],
    ]);
    expect(itens[5]!.parecida).toEqual({ data: '2026-12-01', fluxo: 'Salário' });
  });

  it('converte o sinal pela categoria e grava tudo de uma vez', () => {
    const d = base();
    const linhas = [
      { data: '2026-12-03', descricao: 'Uber', valorCentavos: -1890 },
      { data: '2026-12-06', descricao: 'Pix recebido', valorCentavos: 15000 },
      { data: '2026-12-08', descricao: 'Estorno Uber', valorCentavos: 1890 }, // entrou, mas categoria de gasto
    ];
    const itens = [
      { linha: linhas[0]!, categoriaChave: 'transporte', marcada: true },
      { linha: linhas[1]!, categoriaChave: 'outros (renda)', marcada: true },
      { linha: linhas[2]!, categoriaChave: 'transporte', marcada: true },
      { linha: linhas[2]!, categoriaChave: 'transporte', marcada: false },
    ];
    const lista = itensParaLancamentos(itens, d.categorias);
    expect(lista.map((l) => [l.fluxo, l.valorCentavos])).toEqual([['Transporte', 1890], ['Outros (Renda)', 15000], ['Transporte', -1890]]);
    const { dados, ids } = adicionarLancamentos(d, lista, AGORA, 'X');
    expect(ids).toEqual(['X-0', 'X-1', 'X-2']);
    expect(dados.lancamentos).toHaveLength(6);
    const novo = dados.lancamentos.find((l) => l.id === 'X-1')!;
    expect(novo).toMatchObject({ classificacao: 'Receita', mes: '2026-12', observacao: 'Pix recebido' });
  });

  it('adicionarLancamentos não grava nada se uma linha tiver problema', () => {
    const d = base();
    expect(() =>
      adicionarLancamentos(d, [
        { data: '2026-12-03', valorCentavos: 100, fluxo: 'Transporte', observacao: '' },
        { data: '2026-12-03', valorCentavos: 100, fluxo: 'Não existe', observacao: '' },
      ], AGORA),
    ).toThrow(/Linha 2/);
  });

  it('categoria sem escolha dá erro claro', () => {
    expect(() => itensParaLancamentos([{ linha: { data: '2026-12-01', descricao: 'X', valorCentavos: -1 }, categoriaChave: '', marcada: true }], [])).toThrow(/categoria de "X"/);
  });
});

describe('começar do zero', () => {
  it('categorias únicas, cada tipo do orçamento existe e há receita e despesa', () => {
    const d = dadosIniciais(AGORA);
    const chaves = d.categorias.map((c) => c.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
    const tipos = tiposDeFluxo(d.categorias).map((t) => t.chave);
    for (const t of Object.keys(d.orcamento!.percentuais)) expect(tipos).toContain(t);
    expect(Object.values(d.orcamento!.percentuais).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(d.categorias.some((c) => c.classificacao === 'Receita')).toBe(true);
    expect(d.lancamentos).toEqual([]);
    expect(categoriasIniciais().map((c) => c.nome)).toContain('Cartão de Crédito');
  });

  it('criar conta do patrimônio', () => {
    let d = dadosIniciais(AGORA);
    d = criarConta(d, '  Nubank ', 'BRL', AGORA);
    d = criarConta(d, 'Conta EUA', 'USD', AGORA);
    expect(d.contas).toEqual([
      { chave: 'nubank', nome: 'Nubank', moeda: 'BRL', ordem: 0 },
      { chave: 'conta eua', nome: 'Conta EUA', moeda: 'USD', ordem: 1 },
    ]);
    expect(() => criarConta(d, 'NUBANK', 'BRL', AGORA)).toThrow(/Já existe/);
    expect(() => criarConta(d, ' ', 'BRL', AGORA)).toThrow(/nome/);
  });
});
