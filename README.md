# Painel Financeiro

App para o celular (PWA, instalável e offline) que lê a planilha
**ControleFinanceiro_VR.xlsx** e mostra painéis interativos: resumo, lançamentos,
visão mensal, para onde vai o dinheiro, receitas, orçamento, patrimônio e uma
análise automática com insights.

O app **não substitui a planilha**: você continua lançando tudo no Excel e,
quando quiser, importa o arquivo de novo.

## Privacidade

- **Os dados nunca saem do aparelho.** A planilha é lida no próprio navegador
  e guardada no armazenamento local dele (IndexedDB).
- Não há servidor, analytics, fontes ou scripts de terceiros. Depois de
  instalado, o app funciona sem internet.
- O código pode ficar público (GitHub Pages) porque não contém dados.
  Arquivos `*.xlsx` estão no `.gitignore`; a única exceção é o modelo vazio em
  `dados/ControleFinanceiro_VR.xlsx`.
- Em **Mais → Apagar dados do aparelho** você remove tudo do navegador.

## Como usar

1. Abra o endereço do app no celular (veja "Publicar no GitHub Pages").
2. Instale:
   - Android (Chrome): menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
   - iPhone (Safari): botão Compartilhar → **Adicionar à Tela de Início**.
3. Toque em **Importar planilha** e escolha o `.xlsx`. Ele pode estar no
   aparelho, no Google Drive, no OneDrive etc.; o seletor de arquivos do
   celular mostra todos.
4. Depois de importar, aparece um resumo com avisos, como linhas sem data ou
   fluxos que não estão cadastrados em "Descrição das despesas".
5. Para atualizar, lance no Excel e use **Mais → Importar planilha atualizada**.
   A importação substitui os lançamentos. Metas editadas no app são mantidas.

Dicas:

- O **período** no topo vale para todas as telas, assim como a **comparação**
  (período anterior ou mesmo período do ano passado).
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
src/data/      leitura da planilha (SheetJS), normalização, IndexedDB, CSV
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
build) e Vitest.
