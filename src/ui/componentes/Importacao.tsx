// Botão "Importar planilha" e a folha com o resumo da importação.
import { useRef } from 'react';
import type { Aviso, ResumoImportacao, TipoAviso } from '../../data/tipos';
import { useApp } from '../estado/AppEstado';
import { dataBr, dataHoraBr } from '../formato';
import { Botao } from './base';
import { BottomSheet } from './BottomSheet';
import { IconeAlerta, IconeUpload } from './Icones';

/**
 * Seletor de arquivo. `accept` inclui o tipo MIME do .xlsx para o celular
 * mostrar arquivos do Google Drive / app Arquivos (alguns provedores não
 * informam a extensão).
 */
export function BotaoImportar({ texto = 'Importar planilha', variante = 'primario' as const, className = '' }) {
  const { importarArquivo, importando } = useApp();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        className="hidden"
        accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = ''; // permite reimportar o mesmo arquivo
          if (arquivo) void importarArquivo(arquivo);
        }}
      />
      <Botao variante={variante} className={className} aoTocar={() => input.current?.click()} desativado={importando}>
        <IconeUpload width={18} height={18} />
        {importando ? 'Lendo planilha…' : texto}
      </Botao>
    </>
  );
}

/** Só no desenvolvimento: carrega a planilha falsa de dados/ (npm run gerar:falsa). */
export function BotaoDemo() {
  const { importarArquivo } = useApp();
  if (!import.meta.env.DEV) return null;
  return (
    <Botao
      variante="secundario"
      aoTocar={async () => {
        const r = await fetch('/dados/ControleFinanceiro_FALSO.xlsx');
        if (!r.ok) return alert('Gere antes com: npm run gerar:falsa');
        await importarArquivo(new File([await r.blob()], 'ControleFinanceiro_FALSO.xlsx'));
      }}
    >
      Carregar planilha falsa (dev)
    </Botao>
  );
}

const NOMES_AVISOS: Record<TipoAviso, string> = {
  categoria_desconhecida: 'Categoria desconhecida',
  fluxo_vazio: 'Lançamento sem Fluxo',
  data_invalida: 'Data inválida ou vazia',
  valor_vazio: 'Valor vazio',
  valor_invalido: 'Valor inválido',
  linha_ignorada: 'Linha ignorada',
  aba_ausente: 'Aba ausente',
  cabecalho_ausente: 'Cabeçalho não encontrado',
  categoria_duplicada: 'Categoria duplicada',
  classificacao_desconhecida: 'Classificação desconhecida',
  patrimonio: 'Patrimônio',
  orcamento: 'Orçamento',
};

function agrupar(avisos: Aviso[]) {
  const g = new Map<TipoAviso, Aviso[]>();
  for (const a of avisos) g.set(a.tipo, [...(g.get(a.tipo) ?? []), a]);
  return [...g.entries()];
}

/** Conteúdo do resumo (usado na folha pós-importação e na tela Mais). */
export function DetalhesImportacao({ resumo }: { resumo: ResumoImportacao }) {
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-50 p-3"><dt className="text-slate-500">Lançamentos</dt><dd className="text-xl font-semibold">{resumo.nLancamentos}</dd></div>
        <div className="rounded-xl bg-slate-50 p-3"><dt className="text-slate-500">Categorias</dt><dd className="text-xl font-semibold">{resumo.nCategorias}</dd></div>
        <div className="col-span-2 rounded-xl bg-slate-50 p-3">
          <dt className="text-slate-500">Período coberto</dt>
          <dd className="font-semibold">{resumo.periodo ? `${dataBr(resumo.periodo.inicio)} a ${dataBr(resumo.periodo.fim)}` : 'Nenhum lançamento'}</dd>
        </div>
      </dl>
      <p className="text-slate-500">
        Arquivo <b>{resumo.arquivo}</b>, importado em {dataHoraBr(resumo.importadoEm)}. {resumo.nLinhasVazias} linhas vazias
        da tabela foram ignoradas (normal).
      </p>
      {resumo.avisos.length === 0 ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-emerald-800">Nenhum aviso. Tudo certo!</p>
      ) : (
        <div>
          <h3 className="mb-2 flex items-center gap-1 font-semibold text-amber-700">
            <IconeAlerta width={18} height={18} /> {resumo.avisos.length} aviso(s)
          </h3>
          <ul className="space-y-3">
            {agrupar(resumo.avisos).map(([tipo, lista]) => (
              <li key={tipo} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="font-medium">{NOMES_AVISOS[tipo]} ({lista.length})</p>
                <ul className="mt-1 space-y-1 text-slate-700">
                  {lista.slice(0, 5).map((a, i) => (
                    <li key={i}>{a.linha ? `${a.aba}, linha ${a.linha}: ` : `${a.aba}: `}{a.mensagem}</li>
                  ))}
                  {lista.length > 5 && <li className="text-slate-500">… e mais {lista.length - 5}</li>}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Folha aberta logo depois de importar. */
export function FolhaResumoImportacao() {
  const { resumoRecente, fecharResumoRecente } = useApp();
  return (
    <BottomSheet aberto={resumoRecente !== null} titulo="Planilha importada" aoFechar={fecharResumoRecente}
      rodape={<Botao className="w-full" aoTocar={fecharResumoRecente}>Ver meu painel</Botao>}>
      {resumoRecente && <DetalhesImportacao resumo={resumoRecente} />}
    </BottomSheet>
  );
}
