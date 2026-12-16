# Conferência à mão: aba Mensal × app

A planilha falsa foi gerada com `semente 42`, terminando em dez/2026 e com
lançamentos até o dia 16 de dezembro (`gerarDadosFalsos({ fim: '2026-12', semente: 42, ateDia: 16 })`).
Os dois meses abaixo foram somados à mão, lançamento por lançamento, e
comparados com:
1. o que o **Excel** calculou na aba Mensal (planilha aberta e recalculada no
   Excel em 16/12/2026);
2. o que o app calcula (`visaoMensal` em `src/metrics/totais.ts`).

O teste `tests/metrics/mensal-excel.test.ts` confere os 12 meses de 2026 contra
os valores do Excel e estes dois meses contra a soma manual.

## Fevereiro/2026

| Grupo | Lançamentos | Soma |
|---|---|---|
| Receita | Salário 7.632,00 | **7.632,00** |
| Necessidades básicas | Transporte 251,54 + 222,13 + 177,56 = 651,23 · Supermercado 297,88 + 343,00 + 258,63 + 288,90 = 1.188,41 · Saúde 119,90 · Plano de saúde 462,00 · Seguro de vida 62,50 · Aluguel 1.881,00 · Condomínio 480,00 · Extras (Casa) 456,80 · Internet 109,90 · Celular 59,90 · Energia 221,78 · Água 77,68 · Cartão 39,90 | **5.811,00** |
| Lazer (não essenciais) | Entretenimento 210,51 + 222,69 = 433,20 · Alimentação 64,92 + 81,78 + 156,81 = 303,51 · Assinaturas 55,90 + 21,90 + 19,90 = 97,70 | **834,41** |
| Educação | 228,89 + 350,00 | **578,89** |
| Longo Prazo | 300,00 | **300,00** |
| Investimentos (fora dos gastos) | Liberdade Financeira 1.000,00 + Reserva 200,00 | **1.200,00** |
| **Total de gastos** | 5.811,00 + 834,41 + 578,89 + 300,00 | **7.524,30** |
| **Poupança** | 7.632,00 − 7.524,30 | **107,70** |
| Reserva estimada (6×) | 6 × 7.524,30 | **45.145,80** |
| Essenciais / Receita | 5.811,00 ÷ 7.632,00 | **76,1%** |
| Não essenciais / Receita | 834,41 ÷ 7.632,00 | **10,9%** |

Excel (aba Mensal, coluna fevereiro/26): Receita 7632 · Nec. básicas 5811 ·
Não essenciais 834,41 · Educação 578,89 · Longo Prazo 300 · Total 7524,3 ·
Poupança 107,70. ✅

## Agosto/2026 (mês com gasto anômalo: geladeira)

| Grupo | Lançamentos | Soma |
|---|---|---|
| Receita | Salário 7.632,00 | **7.632,00** |
| Necessidades básicas | Transporte 174,15 + 256,93 + 199,61 = 630,69 · Supermercado 360,56 + 195,71 + 390,25 + 382,26 = 1.328,78 · Saúde 119,90 · Plano de saúde 462,00 · Seguro de vida 62,50 · Aluguel 1.965,64 · Condomínio 480,00 · Internet 109,90 · Celular 59,90 · Energia 165,85 · Água 78,54 · Cartão 39,90 · **Extras (Casa) 3.800,00 (geladeira)** | **9.303,60** |
| Lazer (não essenciais) | Entretenimento 101,80 + 234,43 + 110,54 = 446,77 · Alimentação 95,24 + 41,56 + 37,05 = 173,85 · Assinaturas 97,70 | **718,32** |
| Educação | — | **0,00** |
| Longo Prazo | 300,00 | **300,00** |
| Investimentos (fora dos gastos) | 1.000,00 + 200,00 | **1.200,00** |
| **Total de gastos** | 9.303,60 + 718,32 + 0 + 300,00 | **10.321,92** |
| **Poupança** | 7.632,00 − 10.321,92 | **−2.689,92** |

Excel (coluna agosto/26): Nec. básicas 9303,6 · Não essenciais 718,32 ·
Total 10321,92 · Poupança −2689,92. ✅
