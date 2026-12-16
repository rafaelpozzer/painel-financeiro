// Botão "Importar planilha" e a folha com o resumo da importação.
import { useRef, useState } from 'react';
import type { ResumoMescla } from '../../data/edicao';
import type { Aviso, ResumoImportacao, TipoAviso } from '../../data/tipos';
import { useApp } from '../estado/AppEstado';
import { dataBr, dataHoraBr, moeda } from '../formato';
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
export function DetalhesImportacao({ resumo, mescla }: { resumo: ResumoImportacao; mescla?: ResumoMescla }) {
  return (
    <div className="space-y-4 text-sm">
      {mescla && !mescla.primeiraImportacao && <ResultadoMescla m={mescla} />}
      {mescla && mescla.sumiramDoArquivo.length > 0 && <SumiramDoArquivo m={mescla} />}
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

/** O que a reimportação mudou no app (a planilha é MESCLADA, não substitui). */
function ResultadoMescla({ m }: { m: ResumoMescla }) {
  const itens = [
    m.mescladoPorId && 'O arquivo é um backup do app: mesclado pelos lançamentos, sem duplicar',
    `${m.lancamentosNovos} lançamento(s) novo(s) entraram`,
    m.lancamentosJaNoApp > 0 && `${m.lancamentosJaNoApp} já estavam no app (não foram duplicados)`,
    m.lancamentosIgnorados > 0 && `${m.lancamentosIgnorados} você tinha apagado ou editado no app e continuam como estão`,
    m.categoriasNovas.length > 0 && `Categorias novas: ${m.categoriasNovas.join(', ')}`,
    m.mesesPatrimonioNovos + m.mesesPatrimonioAtualizados > 0 &&
      `Patrimônio: ${m.mesesPatrimonioNovos} mês(es) novo(s), ${m.mesesPatrimonioAtualizados} atualizado(s)`,
    m.mesesPatrimonioMantidos > 0 && `${m.mesesPatrimonioMantidos} mês(es) de patrimônio editados no app foram mantidos`,
    m.mesesPatrimonioIgnorados > 0 && `${m.mesesPatrimonioIgnorados} mês(es) de patrimônio que você apagou no app continuam apagados`,
    m.categoriasAlteradas.length > 0 && `Categorias atualizadas pela planilha: ${m.categoriasAlteradas.join(', ')}`,
    m.contasRemovidas.length > 0 && `Contas que saíram da planilha (sem saldo): ${m.contasRemovidas.join(', ')}`,
  ].filter(Boolean);
  return (
    <div className="rounded-xl bg-teal-50 p-3 text-teal-900">
      <p className="font-semibold">Planilha mesclada com o que já estava no app</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">{itens.map((t) => <li key={String(t)}>{t}</li>)}</ul>
    </div>
  );
}

/**
 * Lançamentos que vieram da planilha e não estão mais no arquivo (apagados ou
 * corrigidos no Excel). Nada some sozinho: o botão remove todos de uma vez.
 */
function SumiramDoArquivo({ m }: { m: ResumoMescla }) {
  const { removerLancamentos, prefs } = useApp();
  const [feito, setFeito] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const lista = m.sumiramDoArquivo;
  const corrigidos = new Set(m.possiveisCorrecoes.map((c) => c.antigo.id));
  if (feito) return <p className="rounded-xl bg-emerald-50 p-3 text-emerald-800">{lista.length} lançamento(s) antigo(s) removido(s).</p>;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
      <p className="font-semibold text-amber-900">{lista.length} lançamento(s) não estão mais na planilha</p>
      <p className="mt-1 text-slate-700">
        Estavam no app (vieram de uma importação anterior), mas sumiram do arquivo: provavelmente você apagou ou corrigiu a
        linha no Excel. {corrigidos.size > 0 && `${corrigidos.size} parecem ter sido corrigidos (a versão nova já entrou). `}
        Enquanto estiverem aqui, contam nos totais.
      </p>
      <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-slate-700">
        {lista.map((l) => (
          <li key={l.id} className="flex justify-between gap-2">
            <span className="min-w-0 truncate">{dataBr(l.data)} · {l.fluxo}{corrigidos.has(l.id) && ' (corrigido)'}</span>
            <span className="numeros shrink-0">{moeda(l.valorCentavos, prefs.ocultarValores)}</span>
          </li>
        ))}
      </ul>
      <Botao variante="secundario" className="mt-2 w-full" desativado={ocupado} aoTocar={async () => {
        setOcupado(true);
        try {
          await removerLancamentos(lista.map((l) => l.id));
          setFeito(true);
        } finally {
          setOcupado(false);
        }
      }}>
        Remover do app ({lista.length})
      </Botao>
    </div>
  );
}

/** Folha aberta logo depois de importar. */
export function FolhaResumoImportacao() {
  const { resumoRecente, fecharResumoRecente, podeDesfazerImportacao, desfazerImportacao } = useApp();
  const [erro, setErro] = useState('');
  return (
    <BottomSheet aberto={resumoRecente !== null} titulo="Planilha importada" aoFechar={fecharResumoRecente}
      rodape={
        <div className="flex gap-2">
          {podeDesfazerImportacao && (
            <Botao variante="secundario" className="flex-1" aoTocar={() => desfazerImportacao().catch((e) => setErro(String(e?.message ?? e)))}>
              Desfazer
            </Botao>
          )}
          <Botao className="flex-1" aoTocar={fecharResumoRecente}>Ver meu painel</Botao>
        </div>
      }>
      {erro && <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-gasto">{erro}</p>}
      {resumoRecente?.backupDesatualizado && (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Este backup foi alterado no Excel depois de exportado, então não dá para restaurá-lo exatamente: ele foi mesclado como uma planilha comum.
        </p>
      )}
      {resumoRecente && <DetalhesImportacao resumo={resumoRecente.resumo} mescla={resumoRecente.mescla} />}
    </BottomSheet>
  );
}

/** O arquivo é um backup do app e já há dados aqui: restaurar ou mesclar? */
export function FolhaEscolhaBackup() {
  const { backupAguardando, decidirBackup } = useApp();
  return (
    <BottomSheet aberto={backupAguardando !== null} titulo="Este arquivo é um backup do app" aoFechar={() => void decidirBackup('cancelar')}>
      {backupAguardando && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">
            Backup feito em {backupAguardando.exportadoEm ? dataHoraBr(backupAguardando.exportadoEm) : 'data desconhecida'}, com{' '}
            {backupAguardando.lancamentos} lançamentos.
          </p>
          <Botao className="w-full" aoTocar={() => void decidirBackup('restaurar')}>Restaurar (substitui tudo pelo backup)</Botao>
          <p className="text-xs text-slate-500">Use num celular novo ou para voltar a como estava no dia do backup. O que foi lançado depois dele some (dá para desfazer logo em seguida).</p>
          <Botao variante="secundario" className="w-full" aoTocar={() => void decidirBackup('mesclar')}>Mesclar com o que está aqui</Botao>
          <p className="text-xs text-slate-500">Junta os lançamentos do backup que ainda não estão no app, sem duplicar.</p>
        </div>
      )}
    </BottomSheet>
  );
}
