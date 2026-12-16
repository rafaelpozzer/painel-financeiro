# Fase 0 — Plano do Painel Financeiro

Documento de planejamento (sem código). Baseado na leitura do arquivo
`Dados/ControleFinanceiro_VR.xlsx` em 15/12/2026.

---

## 0. Decisões tomadas (16/12/2026) — valem sobre o resto do documento

| # | Tema | Decisão |
|---|---|---|
| — | Categorias novas | Só contam depois de cadastradas em "Descrição das despesas". O app soma por Tipo de Fluxo, a partir da TabDespesas. |
| — | Orçamento K5 | O mês acompanhado deve seguir o mês atual sozinho. No app, isso é automático. No modelo, K5 passa a ser `=DATA(ANO(HOJE());MÊS(HOJE());1)`. |
| — | Total do Orçamento | Fica como está: só Necessidades + Educação + Lazer. |
| — | M12/M13 | Correção: as células **têm** fórmula (compartilhada de M11:M13, `K−L`). Não há nada a mudar. |
| — | Cotação vazia | Mantida como na planilha: com a cotação vazia, o Exterior conta como zero. |
| 1 | Sinais | (a) Negativo = estorno/ajuste e reduz a categoria em todas as classificações. O filtro `> 0` da planilha não é copiado. |
| 2 | Rendimento | Rendimento estimado = Δ Riqueza − (Receita − Gastos) do mês. Os aportes aparecem separados. |
| 3 | Patrimônio | Exterior em US$ × a Cotação US$ **da mesma linha** (a cotação do dia em que você preenche). É a fórmula que já existe na planilha. "Sem dado" = contas em R$ zeradas (igual à planilha). A coluna em dólar é a que fica imediatamente à esquerda de "Cotação US$". |
| 4 | Orçamento editado | Mantido entre importações, com botão "restaurar valores da planilha". |
| 5 | Mês corrente | É comparado com os mesmos dias (1 até hoje) do período de comparação. |
| 6 | Modelo | Metadados removidos e pasta renomeada para `dados/`. |
| 7 | Planilha falsa | Gerada editando o XML do modelo com `fflate`, o que preserva formatação, tabelas e gráficos (dependência aprovada). |
| 8 | Navegação | Barra inferior: **Resumo · Entrada · Mensal · Patrimônio · Análise · Mais**. "Entrada" é a lista de lançamentos. A Mensal segue o layout da aba da planilha. Em "Mais" ficam: Para onde vai o dinheiro, Receitas, Orçamento, Importar/Configurações. |
| 9 | Ambiente | Node.js LTS instalado via winget. Repositório git iniciado. |

---

## 1. O que a planilha tem de fato

Abas, nesta ordem: **Entrada**, **Mensal**, **Orçamento**, **Patrimônio**,
**Descrição das despesas**, **Detalhamento** (tabela dinâmica, será ignorada).

### 1.1 Entrada — `TabEntradas` (A2:G1500)
- Cabeçalhos exatos: `Data`, `Valor (R$)`, `Fluxo`, `Tipo de Fluxo`,
  `Classificação`, `Observação`, `Mês/Ano`. ✅ Igual ao descrito.
- 1498 linhas pré-formatadas, todas vazias no modelo.
- `Tipo de Fluxo` = `VLOOKUP(Fluxo; TabDespesas[Fluxo:Classficação]; 3)` e
  `Classificação` = mesma busca, coluna 4. Se o Fluxo não existir, a fórmula
  devolve `""` (texto vazio). Se o Fluxo estiver vazio, devolve o aviso
  "Cuidado! Campo automático, não preencher".
- ⚠️ **Divergência:** nas linhas vazias, o `Mês/Ano` NÃO traz o texto de aviso.
  Ele vem com o valor em cache `1` (= 01/01/1900). Por isso a linha vazia será
  detectada só por *Data E Valor vazios*, nunca pelas colunas de fórmula.

### 1.2 Descrição das despesas — `TabDespesas` (A2:E37)
- Cabeçalhos: `nº`, `Fluxo`, `Descrição`, `Tipo de fluxo`, `Classficação` (sic). ✅
- 35 categorias:
  - **Necessidades básicas (22):** Água, Aluguel, Aluguel #2, Seguro de vida,
    Supermercado, Cartão de Crédito, Celular, Codomínio (sic), Escolas (filhos),
    Internet, Energia, Saúde, Plano de saúde, Transporte, Empréstimo,
    Extras (Casa), Outros (Necessidades básicas), Necessidades Básicas #1…#5.
  - **Lazer (7):** Alimentação (Gastos extras), Assinaturas Mensais,
    Entretenimento mensal, Outros (lazer), Lazer #1…#3.
  - **Educação (1):** Educação.
  - **Longo Prazo (1):** Longo prazo → Classificação **Despesa Futura**.
  - **Investimentos (2):** Liberdade Financeira, Reserva de Emergência.
  - **Receitas (2):** Outros (Renda), Salário.
- Aqui todos os tipos estão escritos "Necessidades básicas" (minúsculo); na aba
  Orçamento aparece "Necessidades Básicas" (D6) e "Necessidades básicas" (J9).
  Confirma a necessidade de comparar textos normalizados.

### 1.3 Mensal
- Janela de 12 meses terminando no mês de `HOJE()`.
- Cada linha soma **um Fluxo pelo nome** (`SOMASES` por coluna C da Entrada),
  e não por Tipo de Fluxo.
  - As linhas de Necessidades básicas apontam para `Descrição!B3:B24`
    (renomear funciona).
  - ⚠️ As linhas de Lazer (Alimentação, Assinaturas, Entretenimento,
    Outros (lazer)) e de Educação / Longo Prazo / Liberdade Financeira /
    Reserva de Emergência estão **digitadas**, não vinculadas. Se você
    renomear "Assinaturas Mensais", a aba Mensal para de somar.
  - ⚠️ Uma categoria nova adicionada depois da linha 37 da TabDespesas
    **não entra** na Mensal. **O app vai somar por Tipo de Fluxo**, então ele
    pega categorias novas. Hoje os dois cálculos dão o mesmo resultado.
- ⚠️ **Inconsistência de sinais:** as linhas `Outros (lazer)`, `Lazer #1`,
  `#2` e `#3` têm o critério extra `Valor > 0`, que ignora valores negativos.
  As outras linhas somam negativos normalmente. Veja a pergunta 1.
- Fórmulas: Receita Total = Salário + Outros (Renda);
  Total de gastos = Nec. básicas + Não essenciais + Educação + Longo Prazo;
  Poupança = Receita − Gastos; Reserva = 6 × Gastos;
  Essenciais/Receita e Não essenciais/Receita. ✅ Igual ao descrito.

### 1.4 Orçamento
- % em E6:E10 = 55 / 15 / 10 / 10 / 10, renda prevista E13 = 10.000,
  dívidas E14 = 0, renda real E15 = E13 − E14. ✅
- O "Acompanhamento mensal" usa um mês **fixo** em K5 (01/08/2023) e soma pela
  coluna `Tipo de Fluxo` (cache de fórmula) da Entrada.
- ⚠️ Pequenos defeitos que o app não vai copiar:
  - "Total" (K14/L14) soma só Necessidades + Educação + Lazer: deixa de fora
    Investimentos e Longo Prazo.
  - M12 e M13 ("Restando" de Educação e Lazer) estão digitados como 1000, sem
    fórmula.
  - Lazer (L13) também tem o filtro `Valor > 0`.

### 1.5 Patrimônio
- Linha 4: `Banco 1`, `Banco 2`, `Papel moeda`, `Corretora X`, `Inter`,
  `Exterior`, `Cotação US$`, `Riqueza`. ✅
- Meses em A5:A23 = jan/2023 a jul/2024 (19 linhas). Você vai acrescentar
  linhas, então o app lê até a primeira data vazia.
- Fórmula da Riqueza: `SE(SOMA(B:F)=0; NÃO.DISP(); SOMA(B:F) + G×H)`.
  - ⚠️ "Sem dado" considera só as contas em R$ (B:F). Um mês com apenas
    Exterior preenchido vira "sem dado".
  - ⚠️ `Cotação US$` está vazia em quase todos os meses (só H19 = 5). Com a
    cotação vazia, o Exterior conta como zero. Veja a pergunta 3.

### 1.6 Outros pontos encontrados
- 🔒 **Metadados no modelo:** o .xlsx guarda o nome do autor original
  (`docProps/core.xml`) e um caminho de SharePoint corporativo
  (`workbook.xml`). Se o modelo for para um repositório público, esses dados vão
  junto. Veja a pergunta 6.
- A pasta se chama `Dados` (D maiúsculo). No Windows tanto faz, mas no
  GitHub/Linux importa. Proponho renomear para `dados/`.
- **Ambiente:** esta máquina não tem Node.js (nem Python). A Fase 1 precisa
  do Node LTS instalado. Também ainda não é um repositório git.

---

## 2. Modelo de dados normalizado

Valores em **centavos inteiros** (`number`), para não acumular erro de ponto
flutuante (0,1 + 0,2). A formatação para R$ só acontece na UI.

```ts
// Chave normalizada: minúsculas, sem espaços duplicados, trim.
// Acentos mantidos ("saúde" ≠ "saude").
type Chave = string;

type Classificacao =
  | 'Receita' | 'Despesa' | 'Despesa Futura' | 'Investimentos' | 'Sem categoria';

interface Categoria {
  chave: Chave;            // "assinaturas mensais"
  nome: string;            // "Assinaturas Mensais" (como está na planilha)
  descricao: string;
  tipoChave: Chave;        // "necessidades básicas"
  tipoNome: string;        // nome de exibição do tipo (1ª grafia encontrada)
  classificacao: Classificacao;
  ordem: number;           // coluna nº
}

interface Lancamento {
  id: string;              // "E-123" (linha da planilha, estável na importação)
  linha: number;
  data: string;            // ISO "2026-03-14"
  mes: string;             // "2026-03" (recalculado da Data)
  valorCentavos: number;   // como lançado; negativo = estorno/ajuste
  fluxo: string;           // texto original
  categoriaChave: Chave | null;   // null → "Sem categoria"
  tipoChave: Chave;               // recalculado via TabDespesas
  classificacao: Classificacao;   // recalculada via TabDespesas
  observacao: string;
}

interface ContaPatrimonio { chave: Chave; nome: string; moeda: 'BRL' | 'USD'; ordem: number }

interface SnapshotPatrimonio {
  mes: string;                              // "2026-03"
  saldosCentavos: Record<Chave, number | null>;
  cotacaoUsd: number | null;
  riquezaCentavos: number | null;           // null = "sem dado"
}

interface Orcamento {
  percentuais: Record<Chave, number>;  // tipoChave → 0.55 …
  rendaPrevistaCentavos: number;
  dividasCentavos: number;
  origem: 'planilha' | 'editado';
}

interface Aviso {
  tipo: 'categoria_desconhecida' | 'data_invalida' | 'valor_vazio'
      | 'linha_ignorada' | 'aba_ausente' | 'cabecalho_ausente' | 'patrimonio';
  aba: string; linha?: number; mensagem: string;
}

interface Importacao {
  arquivo: string; importadoEm: string;
  periodo: { inicio: string; fim: string };
  nLancamentos: number; nCategorias: number; avisos: Aviso[];
}
```

**IndexedDB** (API nativa, com um wrapper pequeno escrito por nós, sem lib
extra): stores `lancamentos`, `categorias`, `patrimonio`, `meta` (importação,
orçamento importado), `prefs` (orçamento editado, olho, tema). Reimportar apaga
e regrava tudo, **menos** `prefs` (veja a pergunta 4).

**Regras de leitura:**
- Abas e colunas localizadas por **nome** (normalizado). A linha de cabeçalho
  é procurada nas primeiras 10 linhas, não fixada.
- Data: aceita número serial do Excel, objeto Date ou texto `dd/mm/aaaa`.
  Datas inválidas ou fora de 2000–2100 geram aviso e a linha é ignorada.
- Valor: número ou texto "1.234,56". Valor vazio com Data preenchida gera
  aviso e a linha é ignorada.
- Fluxo vazio com Data/Valor preenchidos gera aviso e vai para "Sem categoria".

---

## 3. Métricas (src/metrics)

Base: tudo é agregado primeiro por **mês** (`mes` → totais) e depois somado
no período.

| Métrica | Definição |
|---|---|
| Receita | Σ lançamentos com classificação Receita (= Salário + Outros (Renda) hoje) |
| Gasto por tipo | Σ por tipoChave (Nec. básicas, Lazer, Educação, Longo Prazo) |
| Total de gastos | Σ classificação Despesa + Despesa Futura (investimento fora) |
| Investido (aportes) | Σ classificação Investimentos |
| Poupança | Receita − Total de gastos |
| Taxa de poupança | Poupança ÷ Receita (null se receita = 0) |
| Sobra não investida | Poupança − Investido (o que ficou "solto") |
| Essenciais/Receita | Nec. básicas ÷ Receita |
| Não essenciais/Receita | Lazer ÷ Receita (meta 10%) |
| Reserva estimada | 6 × Total de gastos (mensal médio no período) |
| Saldo acumulado | Σ mês a mês de Poupança desde o primeiro lançamento |
| Gasto por categoria | Σ por categoriaChave, + ranking e participação % |
| Variação | Δ R$ e Δ % entre período e comparação, por métrica/tipo/categoria |
| Ano × ano | série jan–dez do ano atual e do anterior para qualquer métrica/categoria |
| Receitas | por fonte, % salário vs. renda extra, tendência (regressão linear simples) |
| Orçamento | planejado = (renda prevista − dívidas) × %; realizado por tipo no mês; restante; % usado |
| Ritmo do mês | projeção = gasto até hoje ÷ dia de hoje × dias do mês |
| Riqueza | Σ contas R$ + Σ contas USD × cotação; null se sem dado |
| Variação patrimonial | Riqueza(m) − Riqueza(m−1), só entre meses com dado |
| Rendimento estimado | ver pergunta 2 |
| Meses de reserva | Riqueza atual ÷ gasto médio mensal (últimos 12 meses) |
| Estatística por categoria | média e desvio-padrão por lançamento (para anomalias) |

**Período e comparação** (`src/metrics/periodo.ts`):
- Atalhos: este mês, mês passado, últimos 3/6/12 meses, este ano, ano passado,
  personalizado (mês inicial–mês final).
- "vs. período anterior" = mesmo nº de meses imediatamente antes.
- "vs. ano passado" = mesmo intervalo deslocado 12 meses.
- Mês atual incompleto: proponho comparar com o mesmo intervalo de dias
  (1 até hoje) do período de comparação, para não comparar meio mês com um
  mês inteiro. Um aviso "até dd/mm" aparece no card.

---

## 4. Telas (wireframes em texto, celular ~375 px)

Estrutura fixa de todas as telas:

```
┌─────────────────────────────────┐
│ ◀ Últimos 6 meses ▾   vs ano ▾ 👁│  ← seletor global (fixo no topo)
├─────────────────────────────────┤
│        conteúdo da tela         │
│                                 │
├─────────────────────────────────┤
│ Resumo Lanç. Mensal Gastos  ⋯  │  ← barra inferior (5 itens;
└─────────────────────────────────┘     "⋯" abre Receitas, Orçamento,
                                         Patrimônio, Análise, Importar)
```
Proposta para a barra: **Resumo · Lançamentos · Gastos · Análise · Mais**.
Mensal, Receitas, Orçamento, Patrimônio e Importar/Configurações ficam em
"Mais". Cinco ícones é o limite confortável para uma mão só.

**1. Resumo**
```
┌───────────────┬───────────────┐
│ Receita       │ Gastos        │
│ R$ 9.800      │ R$ 6.120      │
│ ▲ 3% +R$ 290  │ ▼ 5% −R$ 320  │
├───────────────┼───────────────┤
│ Investido     │ Poupança      │
│ R$ 1.500      │ R$ 3.680 (38%)│
└───────────────┴───────────────┘
[ barras: receita × gastos por mês ]   ← tocar na barra abre Lançamentos do mês
[ linha: saldo acumulado ]
```

**2. Lançamentos**
```
🔍 buscar na observação           [Filtros (2)]
[Lazer ✕] [> R$ 100 ✕]  Limpar
Total filtrado: R$ 1.240,00 · 18 itens   ↕ Data ▾   ⬇ CSV
──────────────────────────────
14/03  Supermercado          R$ 412,30
       Necessidades básicas · "compra do mês"
13/03  Assinaturas Mensais   R$  55,90
...
```
Filtros em bottom sheet: tipo, categoria, classificação, faixa de valor.
Tocar no item abre uma folha de detalhes (todas as colunas + linha da planilha).

**3. Mensal**: tabela meses × grupos (rolagem vertical; no celular cada mês vira
um cartão recolhível, sem rolagem horizontal) + seletor "métrica/categoria" e
gráfico de linhas ano atual × ano passado.

**4. Para onde vai o dinheiro (Gastos)**: rosca por tipo; tocar na fatia faz
drill-down para categorias do tipo; tocar de novo abre os Lançamentos
filtrados. Abaixo, ranking das categorias com ▲▼ vs. comparação.

**5. Receitas**: barras empilhadas por fonte/mês, card "% renda extra",
linha de tendência.

**6. Orçamento**: mês selecionado; uma barra de progresso por tipo
(planejado × realizado, verde/amarelo/vermelho). No mês atual, uma marca de
"ritmo" mostra a projeção até o fim do mês. Botão "Editar metas".

**7. Patrimônio**: área empilhada por conta; barras de variação mensal;
aportes × rendimento estimado; card "meses de reserva".

**8. Análise**: lista de cards ordenados por impacto em R$.
```
⚠ Lazer acima da meta              18% da receita
  Você gastou R$ 1.760 em lazer, 8 p.p. acima da meta de 10%.
  Ver gastos de lazer ›
```

---

## 5. Insights (src/insights, uma função por regra)

Cada regra é `(ctx: ContextoInsight) => Insight | null`, onde `null` significa
"dados insuficientes". Um registro (`regras.ts`) lista as funções; para criar
um insight novo, basta escrever a função e adicioná-la à lista.

| Função | Precisa de |
|---|---|
| `taxaPoupancaVsMedia12m` | ≥ 3 meses |
| `categoriasQueMaisVariaram` | período de comparação com dados |
| `mesmoMesAnoPassado` | ≥ 13 meses |
| `orcamentoEstourado` / `faltaParaEstourar` | orçamento + mês atual |
| `lancamentosAnomalos` (> média + 2σ da categoria, ≥ 5 amostras) | ≥ 5 lançamentos na categoria |
| `mesesAtipicos` (gasto mensal > média + 2σ) | ≥ 6 meses |
| `concentracaoTop3` | ≥ 3 categorias |
| `lazerVsMeta` | receita > 0 |
| `rendaExtra` (participação + tendência) | ≥ 3 meses |
| `reservaEmergencia` | patrimônio com dado |
| `investimentos` (% investida, aporte médio, Δ patrimônio) | aportes ou patrimônio |
| `custoAssinaturas` (média mensal × 12) | categoria do tipo Lazer cujo nome contém "assinatura" |
| `projecaoFimDoAno` | ≥ 3 meses |
| `sazonalidade` (meses mais caros na média) | ≥ 12 meses |

Relevância = |impacto em R$| de cada insight; empate → alerta > atenção > positivo.

---

## 6. Gerador da planilha falsa (Fase 1)

Script `scripts/gerar-planilha-falsa.ts` (roda com Node). Ele parte do modelo
e grava `dados/ControleFinanceiro_FALSO.xlsx` com:
- 24 meses terminando no mês atual; semente fixa (mesmo resultado sempre);
- salário mensal com reajuste anual, 13º em dezembro, PLR eventual e renda
  extra esporádica;
- contas fixas (aluguel, condomínio, internet, energia com sazonalidade de
  verão), supermercado semanal, lazer variável (mais em dez/jan/jul);
- 3 a 5 gastos anômalos (ex.: conserto do carro em Transporte), alguns
  estornos negativos e 1 lançamento com categoria inexistente (para testar o
  aviso);
- Patrimônio crescente com aportes mensais + rendimento de ~0,8% a.m., cotação
  do dólar variando, 1 mês sem dado.

⚠️ **Limitação do SheetJS (versão gratuita):** ao **gravar**, ele não preserva
as definições de tabela (TabEntradas/TabDespesas), a formatação nem os
gráficos. Os dados e as fórmulas comuns ficam. Para o app isso não importa,
porque ele lê por nome de aba e de cabeçalho, mas o arquivo falso vai abrir "cru"
no Excel. Veja a pergunta 7.

---

## 7. Estrutura do projeto

```
dados/                 modelo vazio (+ planilha falsa gerada, ignorada no git)
scripts/               gerador da planilha falsa
src/data/              lerPlanilha.ts, normalizar.ts, texto.ts (chaves), datas.ts, db.ts
src/metrics/           periodo.ts, mensal.ts, categorias.ts, orcamento.ts, patrimonio.ts, receitas.ts
src/insights/          tipos.ts, regras.ts, uma pasta/arquivo por regra
src/ui/                telas/, componentes/, graficos/ (wrapper ECharts), estado/
tests/                 espelha src/ + fixtures (inclui os 2 meses conferidos à mão)
```
Dependências (só as da seção 8): react, react-dom, typescript, vite,
@vitejs/plugin-react, tailwindcss, echarts, vite-plugin-pwa, xlsx (do
cdn.sheetjs.com), vitest. ECharts será importado por módulos (só os gráficos
usados), para o app ficar leve no celular.
Estado global (período, filtros, olho) com React Context, sem lib extra.

---

## 8. Perguntas

1. **Sinais.** Proposta: valor negativo = estorno/ajuste que reduz o total da
   própria categoria em todas as classificações. Uma receita negativa reduz a
   receita. Um Investimento negativo é **resgate** e pode deixar o aporte
   líquido do mês negativo. A planilha **ignora** negativos em
   `Outros (lazer)`, `Lazer #1–3` (Mensal) e no Lazer do Orçamento. O app deve
   (a) somar negativos em tudo, de forma consistente (recomendo), ou (b) copiar
   a planilha exatamente? Com (a), a planilha falsa só terá estornos em
   categorias sem esse filtro, para o teste "bate com a Mensal" continuar válido.
2. **Rendimento estimado.** "Δ patrimônio − aportes" conta como rendimento todo
   dinheiro que sobrou na conta e não foi lançado como Investimento. Como a
   Riqueza inclui as contas bancárias, proponho
   **Rendimento ≈ Δ Riqueza − Poupança do mês (Receita − Gastos)**, já que
   o aporte é só dinheiro trocando de conta dentro do patrimônio. Mostro
   também "aportes" separado. Pode ser assim? (Obs.: se o dinheiro de
   "Longo prazo" fica guardado numa conta sua, ele também aparece como
   rendimento. Ele é gasto de fato ou é separado e guardado?)
3. **Patrimônio.** (a) Cotação US$ vazia: usar a última cotação conhecida
   (recomendo) ou contar Exterior como zero como a planilha? (b) "Sem dado" =
   todas as contas zeradas **incluindo** Exterior? (c) Como identificar a
   coluna em dólar se você renomear "Exterior": proponho "a coluna
   imediatamente à esquerda de Cotação US$".
4. **Orçamento editado no app.** Quando você reimportar a planilha, as metas
   editadas no app devem ser mantidas (recomendo, com o botão "restaurar
   valores da planilha") ou substituídas pelas da planilha?
5. **Mês atual na comparação.** Pode comparar o mês corrente com os mesmos
   dias (1 a hoje) do período de comparação, como proposto na seção 3?
6. **Modelo no repositório.** Para publicar o código, proponho deixar o
   modelo com os metadados (nome do autor e caminho do SharePoint) limpos, ou
   simplesmente não versionar nenhum .xlsx, já que o gerador pode trabalhar
   com o modelo local. O que prefere? E posso renomear `Dados/` para `dados/`?
7. **Planilha falsa "crua".** Aceita que o arquivo falso abra no Excel sem a
   formatação/tabelas originais (limitação do SheetJS)? A alternativa é
   adicionar `fflate` (zip) para editar o XML do modelo diretamente, o que
   preserva tudo, mas é uma dependência fora da seção 8.
8. **Navegação.** A barra inferior com 5 itens (Resumo · Lançamentos · Gastos ·
   Análise · Mais) está ok?
9. **Ambiente.** Preciso do Node.js LTS instalado para a Fase 1
   (`winget install OpenJS.NodeJS.LTS`, depois reabrir o terminal). Também
   proponho `git init` no início da Fase 1.
