// =============================================================================
// "Começar do zero": dados iniciais para quem não tem planilha.
//
// As categorias, tipos e metas são os do modelo ControleFinanceiro_VR.xlsx
// (sem as linhas "#1, #2..." reservadas para preencher). Tudo pode ser mudado
// depois no app (criar categoria, metas do orçamento, contas do patrimônio).
// =============================================================================

import { chaveDe } from './texto';
import type { Categoria, Classificacao, DadosApp } from './tipos';

type Linha = [nome: string, descricao: string];

const GRUPOS: { tipo: string; classificacao: Classificacao; categorias: Linha[] }[] = [
  {
    tipo: 'Necessidades básicas',
    classificacao: 'Despesa',
    categorias: [
      ['Aluguel', ''],
      ['Condomínio', ''],
      ['Água', ''],
      ['Energia', ''],
      ['Internet', ''],
      ['Celular', 'Plano de telefonia; crédito de celular.'],
      ['Supermercado', ''],
      ['Transporte', 'Ônibus, combustível, aplicativo, seguro e revisão do carro.'],
      ['Saúde', 'Academia, consultas, dentista, remédios.'],
      ['Plano de saúde', ''],
      ['Seguro de vida', ''],
      ['Escolas (filhos)', 'Mensalidade e material escolar.'],
      ['Cartão de Crédito', 'Pagamento da fatura do cartão (quando não lança as compras uma a uma).'],
      ['Empréstimo', 'Dinheiro emprestado (curto prazo).'],
      ['Extras (Casa)', 'Gastos da casa que não se repetem.'],
      ['Outros (Necessidades básicas)', 'Outro gasto básico que não está na lista. Use a observação para lembrar o que foi.'],
    ],
  },
  {
    tipo: 'Lazer',
    classificacao: 'Despesa',
    categorias: [
      ['Alimentação (Gastos extras)', 'Restaurantes, lanches, delivery.'],
      ['Assinaturas Mensais', 'Streaming, música, apps.'],
      ['Entretenimento mensal', 'Bares, festas, passeios.'],
      ['Outros (lazer)', 'Outro gasto de lazer. Use a observação para lembrar o que foi.'],
    ],
  },
  { tipo: 'Educação', classificacao: 'Despesa', categorias: [['Educação', 'Cursos e livros.']] },
  {
    tipo: 'Longo Prazo',
    classificacao: 'Despesa Futura',
    categorias: [['Longo prazo', 'Dinheiro separado para planos futuros: carro, casa, faculdade dos filhos.']],
  },
  {
    tipo: 'Investimentos',
    classificacao: 'Investimentos',
    categorias: [
      ['Liberdade Financeira', 'Dinheiro destinado a investimentos.'],
      ['Reserva de Emergência', 'Reserva para emergências (cerca de 6 meses do custo mensal).'],
    ],
  },
  {
    tipo: 'Receitas',
    classificacao: 'Receita',
    categorias: [
      ['Salário', 'Salário e pró-labore.'],
      ['Outros (Renda)', '13º, PLR, renda extra, rendimentos.'],
    ],
  },
];

/** Categorias do modelo, na ordem da planilha. */
export function categoriasIniciais(): Categoria[] {
  let ordem = 0;
  return GRUPOS.flatMap((g) =>
    g.categorias.map(([nome, descricao]) => ({
      chave: chaveDe(nome),
      nome,
      descricao,
      tipoChave: chaveDe(g.tipo),
      tipoNome: g.tipo,
      classificacao: g.classificacao,
      ordem: ++ordem,
    })),
  );
}

/** Dados de um app novo, sem planilha: categorias e metas prontas, sem lançamentos. */
export function dadosIniciais(agora: string): DadosApp {
  const categorias = categoriasIniciais();
  return {
    versao: 2,
    categorias,
    lancamentos: [],
    contas: [],
    patrimonio: [],
    // Metas do modelo (regra 55/15/10/10/10). A renda prevista fica 0: o
    // orçamento usa a renda real do mês até você informar uma.
    orcamento: {
      percentuais: { 'necessidades básicas': 0.55, investimentos: 0.15, 'longo prazo': 0.1, educação: 0.1, lazer: 0.1 },
      nomesTipos: {
        'necessidades básicas': 'Necessidades Básicas',
        investimentos: 'Investimentos',
        'longo prazo': 'Longo Prazo',
        educação: 'Educação',
        lazer: 'Lazer',
      },
      rendaPrevistaCentavos: 0,
      dividasCentavos: 0,
    },
    resumo: {
      arquivo: 'Começou do zero (sem planilha)',
      importadoEm: agora,
      periodo: null,
      nLancamentos: 0,
      nCategorias: categorias.length,
      nLinhasVazias: 0,
      avisos: [],
    },
    ignorados: [],
    ultimoBackup: null,
    alteradoEm: agora,
  };
}
