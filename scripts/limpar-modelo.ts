// =============================================================================
// Limpa o modelo vazio antes de ir para o repositório público.
//
//   npm run limpar:modelo
//
// - Remove metadados pessoais (autor, caminho do SharePoint, etc.).
// - Faz o Orçamento acompanhar o mês atual sozinho (K5 = mês de HOJE()).
// Edita dados/ControleFinanceiro_VR.xlsx no lugar. Pode rodar mais de uma vez.
// =============================================================================

import { readFileSync, writeFileSync } from 'node:fs';
import { abrirXlsx, fecharXlsx, forcarRecalculo, limparMetadados, orcamentoNoMesAtual } from '../src/data/xlsx-xml.ts';

const caminho = process.argv[2] ?? 'dados/ControleFinanceiro_VR.xlsx';

const arquivos = abrirXlsx(readFileSync(caminho));
limparMetadados(arquivos);
orcamentoNoMesAtual(arquivos);
forcarRecalculo(arquivos); // garante que o Excel calcule o K5 novo ao abrir
writeFileSync(caminho, fecharXlsx(arquivos));

console.log(`Modelo limpo: ${caminho}`);
