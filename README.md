# Painel Financeiro

App para o celular (PWA, instalável e offline) que lê a planilha
**ControleFinanceiro_VR.xlsx** e mostra painéis interativos: resumo, lançamentos,
visão mensal, para onde vai o dinheiro, receitas, orçamento, patrimônio e uma
análise automática com insights.

O app **substitui a planilha no dia a dia**: o histórico vem da planilha (uma
importação) — ou você **começa do zero**, sem planilha — e, daí em diante, lança
as entradas (à mão ou importando o **extrato do banco**) e os saldos do
patrimônio no próprio app. Todos os painéis e insights se atualizam na hora. Para ter uma
cópia fora do celular, o app exporta um backup no formato da planilha.

## Privacidade

- **Os dados nunca saem do aparelho.** A planilha é lida no próprio navegador
  e guardada no armazenamento local dele (IndexedDB).
- Não há servidor, analytics, fontes ou scripts de terceiros. Depois de
  instalado, o app funciona sem internet.
- O código pode ficar público (GitHub Pages) porque não contém dados.
  Arquivos `*.xlsx` estão no `.gitignore`; a única exceção é o modelo vazio em
  `dados/ControleFinanceiro_VR.xlsx`.
- Em **Mais → Apagar dados do aparelho** você remove tudo do navegador.
- Como os dados ficam só no navegador, **faça backup** (Mais → Backup). Se o
  navegador for limpo ou você trocar de celular, só o backup traz de volta o que
  foi lançado no app. O Resumo lembra quando há alterações há mais de 7 dias
  sem backup.

## Como usar

1. Abra o endereço do app no celular (veja "Publicar no GitHub Pages").
2. Instale:
   - Android (Chrome): menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
   - iPhone (Safari): botão Compartilhar → **Adicionar à Tela de Início**.
3. No primeiro acesso, escolha:
   - **Importar planilha**: escolha o `.xlsx` (no aparelho, Google Drive,
     OneDrive etc.; o seletor de arquivos do celular mostra todos); ou
   - **Começar do zero**: para quem nunca usou a planilha. O app já vem com as
     categorias e as metas de orçamento do modelo (55% necessidades, 15%
     investimentos, 10% longo prazo, 10% educação, 10% lazer). Informe a renda
     em Orçamento → Definir renda e metas, e cadastre as contas em Patrimônio.
4. Depois de importar, aparece um resumo com avisos, como linhas sem data ou
   fluxos que não estão cadastrados em "Descrição das despesas".
5. No dia a dia:
   - **Entrada → botão +**: data (Hoje/Ontem), valor, categoria (as mais usadas
     aparecem como atalhos) e observação. Marque *Estorno/ajuste* para um valor
     negativo. Dá para criar uma categoria nova dentro de um tipo de fluxo.
     **Salvar e outro** mantém a data para lançar vários seguidos.
     - **Forma de pagamento** (Pix, Débito, Crédito, Dinheiro) é opcional.
       No **Crédito** aparece *Em quantas parcelas?*: digite o valor TOTAL da
       compra e o app cria uma parcela por mês, no mesmo dia (o centavo que
       sobra vai na 1ª). As parcelas futuras ficam em "N parcelas a vencer" e
       só entram nos painéis quando o dia chega. Ao apagar uma parcela, dá para
       apagar só ela ou ela e as próximas.
     - **Repetir todo mês** cria um lançamento recorrente (veja abaixo).
   - **Recorrentes** (Mais → Lançamentos recorrentes): aluguel, assinaturas,
     salário. No dia de cada mês aparece no Resumo e na Entrada o aviso
     *Para lançar*. Confira o valor e toque em **Lançar** ou **Não lançar**: o
     aviso só some quando você escolhe, mesmo que você abra o app dias depois
     (meses atrasados aparecem todos).
   - **Selecionar vários** (Entrada): marque lançamentos para trocar a
     categoria de todos de uma vez ou apagá-los.
   - **Buscar** acha texto na observação, na categoria e na forma de pagamento;
     digitando um número (ex.: `18` ou `18,90`), acha esse valor.
   - **Entrada → Importar extrato**: escolha o arquivo do banco — **OFX**
     (o mais confiável; quase todo banco exporta), **CSV**, **PDF** ou a
     planilha `.xlsx`/`.xls` do banco. Abre uma lista para conferir:
     - cada linha já vem com uma categoria: a da sua **regra** (Mais → Regras
       do extrato: "descrição contém *uber*" → Transporte; vale a regra de
       texto mais longo), senão a que você usou antes para a mesma descrição ("UBER *TRIP 1234" e "Uber Trip 9876" contam como iguais) ou,
       sem histórico, uma genérica marcada em amarelo ("Outros…");
     - trocar a categoria de uma linha troca a das linhas iguais, e aparece
       **Sempre usar esta categoria** para criar a regra na hora;
     - a descrição do banco vira a observação (dá para editar);
     - vêm **desmarcadas**: linhas que parecem já lançadas (mesmo valor, até 2
       dias de diferença) e o **pagamento da fatura do cartão** (se você lança
       as compras do cartão, contar o pagamento duplicaria o gasto);
     - fatura de cartão em CSV/PDF: as compras viram saídas. Se o sinal vier
       trocado, marque **Inverter entradas e saídas**. As compras da fatura
       entram com a forma de pagamento Crédito;
     - PDF é lido "de melhor esforço" (PDF não tem tabela de verdade): confira
       antes. PDF com senha pede a senha, que não fica guardada. PDF escaneado
       (foto) não é lido: use o OFX ou CSV.
     Depois de adicionar, **Desfazer esta importação** tira tudo de volta.
   - Toque num lançamento → **Corrigir ou apagar** (vale também para os que
     vieram da planilha).
   - **Patrimônio → Atualizar saldos**: saldo de cada conta no fim do mês e a
     cotação do dólar. O formulário já vem com os saldos do último mês; toque
     num mês da lista para corrigi-lo. **+ Adicionar conta** cria uma conta nova
     (em R$ ou US$).
   - **Metas** (Patrimônio): um objetivo com as contas que contam para ele e o
     alvo em valor fixo (ex.: R$ 30.000) ou em meses do seu gasto médio
     (ex.: reserva de 6 meses). O progresso usa o saldo do último mês lançado.
   - **Organizar** (Mais): renomear, mudar o tipo, arquivar (some das listas,
     o histórico fica) ou apagar categorias — apagar uma categoria em uso pede
     para onde mover os lançamentos; renomear, arquivar ou apagar contas do
     patrimônio (conta com saldo lançado só pode ser arquivada). Atenção: se
     você renomear uma categoria e depois reimportar a planilha antiga, o nome
     antigo volta como categoria vazia (é só arquivar ou apagar).
6. **Backup**: Mais → **Compartilhar backup** (no celular: manda direto para
   Drive, WhatsApp, e-mail…) ou **Baixar backup (.xlsx)** gera a sua planilha (com
   fórmulas, tabelas e gráficos) com todos os dados de hoje. Ela abre no Excel e
   guarda, numa aba oculta, a cópia completa do app. Importada de volta, o app
   pergunta: **Restaurar** (substitui tudo, exatamente como estava) ou
   **Mesclar** (junta sem duplicar). Se o backup foi alterado no Excel depois,
   ele é tratado como uma planilha comum.

### Importar de novo (mescla)

Importar uma planilha com o app já em uso **não apaga nada**:

- entram só os lançamentos que ainda não estão no app (cada linha é reconhecida
  por data, valor, fluxo e observação);
- o que você lançou, corrigiu ou apagou no app fica como está (um lançamento
  apagado no app não volta);
- categorias novas da planilha são acrescentadas;
- categorias que já vieram da planilha seguem o que estiver nela (tipo,
  classificação, descrição);
- meses de patrimônio editados no app são mantidos; os outros são atualizados;
  meses apagados no app continuam apagados;
- contas que saíram do cabeçalho do Patrimônio (ex.: renomeadas) e não têm
  saldo em nenhum mês são retiradas;
- lançamentos que estavam no app mas **sumiram do arquivo** (apagados ou
  corrigidos no Excel) aparecem no resumo, com um botão para removê-los;
- o orçamento (% e renda) vem da planilha; metas editadas no app continuam
  valendo por cima.

Antes de cada importação o app guarda uma cópia: **Desfazer** (no resumo ou em
Mais) volta tudo como estava.

Se você lançar a mesma despesa no app **e** no Excel, ela aparece duas vezes.
Escolha um lugar para lançar (o app) e use a planilha só como backup.

Dicas:

- O **período** no topo vale para todas as telas, assim como a **comparação**
  (período anterior ou mesmo período do ano passado). Além dos atalhos
  ("Este ano", "Tudo (visão geral)"...), dá para marcar meses soltos com
  caixinhas: **Todos**, uma por **ano** e uma por **mês**.
- **Patrimônio** tem período próprio: por padrão mostra desde o primeiro saldo
  até hoje; dá para escolher um ano, os últimos 12 meses ou o período do topo.
- Valores aceitam "1.500", "1.500,00" ou "1500"; embaixo do campo aparece como
  o app entendeu (= R$ 1.500,00).
- Quando sai uma versão nova do app, aparece **Atualizar** na parte de baixo.
- O **olho** no topo esconde os valores (bom para usar em público).
- Tocar num card, numa barra, numa fatia ou numa linha abre a lista de
  lançamentos já filtrada.
- Em **Entrada** dá para exportar os lançamentos filtrados em CSV.
- Em **Mais → Aparência**: claro, escuro ou igual ao celular.

## Regras de cálculo (iguais às da planilha)

- **Receita / Gastos / Investido** seguem a classificação do *Tipo de fluxo*
  na aba "Descrição das despesas". Gastos = Despesa + Despesa Futura (Longo
  Prazo); Investimentos ficam de fora dos gastos.
- Um fluxo **só conta depois de cadastrado** em "Descrição das despesas". Os
  não cadastrados aparecem como "Sem categoria", fora dos totais, com aviso.
- **Valores negativos** são estornos/ajustes e reduzem a própria categoria.
  Investimento negativo é resgate.
- **Exterior** (US$) × a **cotação da mesma linha**. Uma linha de patrimônio
  com as contas em R$ zeradas é "sem dado" (não vira zero no gráfico).
- **Rendimento estimado** = variação do patrimônio − (receita − gastos) do
  intervalo.
- Mês **em andamento** é comparado com os mesmos dias do outro período.
- **Orçamento**: o total soma só Necessidades + Educação + Lazer, como na
  planilha. No mês atual, a projeção é o gasto até hoje somado ao que você
  costuma gastar no resto do mês (média dos últimos 6 meses).

As decisões completas estão em [docs/PLANO_FASE0.md](docs/PLANO_FASE0.md). A
conferência dos números com o Excel está em
[docs/conferencia-mensal.md](docs/conferencia-mensal.md).

## Desenvolvimento

Requisitos: [Node.js](https://nodejs.org) 22.18 ou mais recente (os scripts em
TypeScript rodam direto no Node).

```powershell
npm install
```

```powershell
npm run gerar:falsa
```

```powershell
npm run dev
```

- `npm run gerar:falsa` cria `dados/ControleFinanceiro_FALSO.xlsx` com 24
  meses de dados inventados (fica fora do Git). No modo de desenvolvimento, o
  botão "Carregar planilha falsa (dev)" importa essa planilha.
- `npm test`: todos os testes (inclui a conferência com os valores da aba
  Mensal do Excel).
- `npm run build`: checagem de tipos + build de produção em `dist/`.
- `npm run preview`: serve o `dist/` localmente para testar o modo offline.
- `npm run gerar:icones`: recria os ícones em `public/`.
- `npm run limpar:modelo`: limpa os metadados do modelo vazio em `dados/`.

### Organização do código

```
src/data/      leitura da planilha (SheetJS), normalização, IndexedDB, CSV,
               edição no app e mescla (edicao.ts), backup .xlsx (exportarPlanilha.ts),
               dados do "começar do zero" (modeloInicial.ts), recorrentes.ts,
               organizar.ts (lote, categorias, contas, regras, metas)
src/data/extrato/  extrato do banco: OFX, CSV, PDF (pdf.js) e a conferência
               (sugestão de categoria, repetidas, fatura) — conciliar.ts
src/metrics/   todas as contas (funções puras, testadas)
src/insights/  regras da tela Análise (uma função por regra)
src/ui/        telas e componentes React — só exibem, não calculam
scripts/       gerador da planilha falsa, ícones, limpeza do modelo
tests/         testes (Vitest)
```

### Como adicionar um insight

1. Crie `src/insights/regras/minhaRegra.ts` com uma função
   `(ctx) => Insight | null`. Devolva `null` quando não houver dados
   suficientes. Use as regras existentes como modelo; `apoio.ts` tem atalhos
   para montar o texto (`frase`, `R` para R$, `P` para %).
2. Acrescente a função na lista `REGRAS` de `src/insights/regras.ts`.
3. Escreva um teste em `tests/insights/regras.test.ts` (um caso em que a regra
   dispara e um em que devolve `null`).

A tela Análise ordena os insights pelo impacto em R$ (`impacto`). Em caso de
empate, vale alerta > atenção > positivo > info.

## Publicar no GitHub Pages

O repositório já tem o workflow `.github/workflows/publicar.yml`. Ele roda os
testes, faz o build e publica a cada push na branch `main`.

1. Crie um repositório no GitHub (pode ser público; não há dados no código).
2. Envie o código:

   ```powershell
   git remote add origin https://github.com/SEU_USUARIO/painel-financeiro.git
   ```

   ```powershell
   git push -u origin main
   ```

3. No GitHub: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**.
4. Acompanhe na aba **Actions**. Ao terminar, o endereço aparece em
   Settings → Pages (algo como `https://SEU_USUARIO.github.io/painel-financeiro/`).

Antes de cada push, confira com `git status` que nenhuma planilha sua está
sendo enviada (o `.gitignore` já bloqueia `*.xlsx`).

Quando você publica uma versão nova, o app instalado se atualiza sozinho na
próxima vez que for aberto com internet.

## Tecnologias

Vite, React, TypeScript, Tailwind CSS, Apache ECharts, vite-plugin-pwa,
SheetJS (do CDN oficial cdn.sheetjs.com, baixado na instalação e embutido no
build), pdf.js (`pdfjs-dist`, para ler extratos em PDF; embutido no build e só
carregado quando você escolhe um PDF) e Vitest.
