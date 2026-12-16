// =============================================================================
// Gera dados financeiros FALSOS, porém realistas, para desenvolver e testar.
//
// É determinístico: a mesma semente e o mesmo mês final geram exatamente os
// mesmos dados (usamos um gerador pseudoaleatório próprio, não Math.random).
//
// O que existe nos dados (24 meses por padrão):
// - salário com reajuste anual, 13º (nov/dez), PLR (março), freelas eventuais;
// - contas fixas (aluguel com reajuste em julho, condomínio, internet...);
// - energia mais cara no verão; lazer maior em dez/jan/jul;
// - assinaturas mensais (uma nova a partir do 7º mês);
// - gastos ANÔMALOS (conserto do carro, dentista, geladeira, compras de Natal);
// - ESTORNOS negativos (só em categorias sem o filtro "> 0" da aba Mensal);
// - 1 lançamento com categoria inexistente ("Pet shop"), para testar avisos;
// - patrimônio crescente (aportes + rendimento), dólar oscilando, 1 mês sem dado.
// =============================================================================

import { diasNoMes, isoDe, somarMeses } from '../../src/data/datas.ts';

export interface LancamentoFalso {
  data: string;          // "2026-03-14"
  valorCentavos: number;
  fluxo: string;
  observacao: string;
}

export interface PatrimonioFalso {
  mes: string;                    // "2026-03"
  /** Saldos em centavos, na ordem: Banco 1, Banco 2, Papel moeda, Corretora X, Inter. */
  saldosBrl: number[];
  exteriorUsdCentavos: number;
  cotacao: number | null;
}

export interface DadosFalsos {
  lancamentos: LancamentoFalso[];
  patrimonio: PatrimonioFalso[];
}

export interface OpcoesGerador {
  fim: string;          // último mês, "AAAA-MM"
  meses?: number;       // padrão 24
  semente?: number;     // padrão 42
  /** No último mês, só gera lançamentos até este dia (simula o mês corrente). */
  ateDia?: number;
}

/**
 * Classificação de cada Fluxo usado aqui (só para simular o patrimônio).
 * O APP nunca faz isso: ele lê as categorias da planilha.
 */
const CLASSE: Record<string, 'receita' | 'gasto' | 'reserva' | 'liberdade'> = {
  'Salário': 'receita',
  'Outros (Renda)': 'receita',
  'Reserva de Emergência': 'reserva',
  'Liberdade Financeira': 'liberdade',
};

/** Gerador pseudoaleatório "mulberry32": pequeno, rápido e reproduzível. */
function criarSorteio(semente: number) {
  let a = semente >>> 0;
  const proximo = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    /** Número real entre a e b. */
    entre: (min: number, max: number) => min + (max - min) * proximo(),
    /** Inteiro entre a e b (inclusive). */
    inteiro: (min: number, max: number) => Math.floor(min + (max - min + 1) * proximo()),
    /** true com probabilidade p. */
    chance: (p: number) => proximo() < p,
    /** Valor em centavos entre a e b reais. */
    reais: (min: number, max: number) => Math.round((min + (max - min) * proximo()) * 100),
  };
}

const c = (reais: number) => Math.round(reais * 100);

export function gerarDadosFalsos(opcoes: OpcoesGerador): DadosFalsos {
  const totalMeses = opcoes.meses ?? 24;
  const sorteio = criarSorteio(opcoes.semente ?? 42);
  const meses = Array.from({ length: totalMeses }, (_, i) => somarMeses(opcoes.fim, i - totalMeses + 1));
  const anoInicial = Number(meses[0]!.slice(0, 4));

  const lancamentos: LancamentoFalso[] = [];
  const patrimonio: PatrimonioFalso[] = [];

  // Estado do patrimônio (em centavos; dólar em centavos de dólar).
  let banco1 = c(4000), banco2 = c(8000), corretora = c(15000), inter = c(5000);
  let usd = c(1000), cotacao = 5.1;
  let reajustesAluguel = 0;

  meses.forEach((mes, idx) => {
    const ano = Number(mes.slice(0, 4));
    const m = Number(mes.slice(5, 7));
    const ultimoDia = diasNoMes(mes);
    const ehUltimo = idx === totalMeses - 1;
    const doMes: LancamentoFalso[] = [];

    /** Adiciona um lançamento (respeitando o "ateDia" do mês corrente). */
    const add = (dia: number, valorCentavos: number, fluxo: string, observacao = '') => {
      const d = Math.min(Math.max(1, dia), ultimoDia);
      if (ehUltimo && opcoes.ateDia !== undefined && d > opcoes.ateDia) return;
      doMes.push({ data: isoDe(ano, m, d), valorCentavos, fluxo, observacao });
    };

    const anosPassados = ano - anoInicial;
    const verao = [12, 1, 2, 3].includes(m);
    const ferias = [12, 1, 7].includes(m);
    if (m === 7 && idx > 0) reajustesAluguel++;

    // ---- Receitas ----
    const salario = c(7200 * 1.06 ** anosPassados);
    add(5, salario, 'Salário', 'Salário');
    if (m === 11) add(25, Math.round(salario / 2), 'Outros (Renda)', '13º salário - 1ª parcela');
    if (m === 12) add(20, Math.round(salario / 2), 'Outros (Renda)', '13º salário - 2ª parcela');
    if (m === 3) add(15, sorteio.reais(3500, 5000), 'Outros (Renda)', 'PLR');
    if (sorteio.chance(0.3)) add(sorteio.inteiro(1, 28), sorteio.reais(400, 1500), 'Outros (Renda)', 'Freela');

    // ---- Necessidades básicas (fixas) ----
    add(10, c(1800 * 1.045 ** reajustesAluguel), 'Aluguel', 'Aluguel');
    add(10, c(480), 'Codomínio', 'Condomínio');
    add(12, c(109.9), 'Internet', 'Fibra 500 MB');
    add(12, c(59.9), 'Celular', 'Plano controle');
    add(15, Math.round(c(170) * (verao ? 1.4 : 1) * sorteio.entre(0.9, 1.1)), 'Energia', 'Conta de luz');
    add(15, sorteio.reais(75, 105), 'Água', 'Conta de água');
    add(8, c(420 * 1.1 ** anosPassados), 'Plano de saúde', 'Plano de saúde');
    add(8, c(62.5), 'Seguro de vida', 'Seguro de vida');
    add(20, c(39.9), 'Cartão de Crédito', 'Anuidade parcelada');
    add(5, c(119.9), 'Saúde', 'Academia');
    if (sorteio.chance(0.4)) add(sorteio.inteiro(1, 28), sorteio.reais(60, 350), 'Saúde', 'Farmácia / consulta');

    // ---- Necessidades básicas (variáveis) ----
    for (const dia of [3, 10, 17, 24]) {
      add(dia + sorteio.inteiro(0, 2), sorteio.reais(180, 420), 'Supermercado', 'Compra da semana');
    }
    for (const dia of [2, 12, 22]) add(dia, sorteio.reais(150, 260), 'Transporte', 'Combustível');
    if (sorteio.chance(0.25)) add(sorteio.inteiro(1, 28), sorteio.reais(80, 600), 'Extras (Casa)', 'Manutenção da casa');

    // ---- Lazer ----
    const nRestaurantes = sorteio.inteiro(3, 6) + (ferias ? 2 : 0);
    for (let k = 0; k < nRestaurantes; k++) {
      add(sorteio.inteiro(1, 28), sorteio.reais(35, 160), 'Alimentação (Gastos extras)', 'Restaurante / lanche');
    }
    add(7, c(55.9), 'Assinaturas Mensais', 'Netflix');
    add(9, c(21.9), 'Assinaturas Mensais', 'Spotify');
    if (idx >= 6) add(14, c(19.9), 'Assinaturas Mensais', 'Amazon Prime');
    const nSaidas = sorteio.inteiro(1, 3) + (ferias ? 1 : 0);
    for (let k = 0; k < nSaidas; k++) {
      add(sorteio.inteiro(1, 28), sorteio.reais(60, 280), 'Entretenimento mensal', 'Bar / show / cinema');
    }
    if (sorteio.chance(0.2)) add(sorteio.inteiro(1, 28), sorteio.reais(80, 400), 'Outros (lazer)', 'Passeio');
    if (m === 7 && anosPassados === 0) add(18, c(2800), 'Outros (lazer)', 'Viagem de férias');
    if (m === 1 && anosPassados === 1) add(18, c(3400), 'Outros (lazer)', 'Viagem de férias');

    // ---- Educação e Longo prazo ----
    if (sorteio.chance(0.5)) add(sorteio.inteiro(1, 28), sorteio.reais(40, 250), 'Educação', 'Livro / curso online');
    if (m === 2) add(20, c(350), 'Educação', 'Material do semestre');
    add(6, c(300), 'Longo prazo', 'Troca de carro');

    // ---- Investimentos ----
    add(6, c(m === 3 || m === 12 ? 2000 : 1000), 'Liberdade Financeira', 'Aporte mensal');
    add(6, c(idx < 12 ? 400 : 200), 'Reserva de Emergência', 'Aporte na reserva');

    // ---- Anomalias, estornos e categoria desconhecida ----
    if (idx === 7) add(16, c(3200), 'Transporte', 'Conserto do carro (embreagem)');
    if (idx === 14) add(9, c(2600), 'Saúde', 'Tratamento dentário');
    if (idx === 19) add(21, c(3800), 'Extras (Casa)', 'Geladeira nova');
    if (m === 12 && anosPassados === 0) add(22, c(1250), 'Supermercado', 'Compras de Natal');
    if (idx === 9) add(19, -c(85.4), 'Supermercado', 'Estorno - produto devolvido');
    if (idx === 16) add(26, -c(120), 'Transporte', 'Reembolso de combustível (viagem a trabalho)');
    if (idx === 11) add(13, c(189.9), 'Pet shop', 'Ração e banho');

    doMes.sort((a, b) => a.data.localeCompare(b.data));
    lancamentos.push(...doMes);

    // ---- Patrimônio do fim do mês ----
    let receita = 0, gastos = 0, aporteReserva = 0, aporteLiberdade = 0;
    for (const l of doMes) {
      const classe = CLASSE[l.fluxo] ?? 'gasto';
      if (classe === 'receita') receita += l.valorCentavos;
      else if (classe === 'reserva') aporteReserva += l.valorCentavos;
      else if (classe === 'liberdade') aporteLiberdade += l.valorCentavos;
      else gastos += l.valorCentavos;
    }
    banco1 += receita - gastos - aporteReserva - aporteLiberdade;
    banco2 = Math.round(banco2 * 1.0085) + aporteReserva;
    corretora = Math.round(corretora * 1.009 + aporteLiberdade * 0.7);
    inter = Math.round(inter * 1.0075 + aporteLiberdade * 0.3);
    usd = Math.round(usd * 1.004);
    cotacao = Math.min(6.2, Math.max(4.6, Math.round(cotacao * sorteio.entre(0.97, 1.03) * 100) / 100));
    if (m % 3 === 0) {               // a cada trimestre compra US$ 200
      usd += c(200);
      banco1 -= Math.round(c(200) * cotacao);
    }
    if (banco1 < c(500)) {           // conta corrente baixa: puxa da reserva
      const falta = c(1500) - banco1;
      banco1 += falta;
      banco2 -= falta;
    }
    const papelMoeda = sorteio.reais(150, 450);

    // Mês sem dado (esqueci de preencher) e mês corrente ainda não fechado.
    const semDado = idx === 10 || (ehUltimo && opcoes.ateDia !== undefined && opcoes.ateDia < ultimoDia);
    patrimonio.push(
      semDado
        ? { mes, saldosBrl: [0, 0, 0, 0, 0], exteriorUsdCentavos: 0, cotacao: null }
        : { mes, saldosBrl: [banco1, banco2, papelMoeda, corretora, inter], exteriorUsdCentavos: usd, cotacao },
    );
  });

  return { lancamentos, patrimonio };
}
