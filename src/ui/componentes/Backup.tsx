// Backup em .xlsx (no formato da sua planilha) e lembrete para fazê-lo.
// Os dados ficam só no navegador: se ele for limpo, só o backup salva você.
import { useState } from 'react';
import { backupPendente } from '../../data/edicao';
// O modelo vazio vira um arquivo do app (guardado também para uso offline).
import urlModelo from '../../../dados/ControleFinanceiro_VR.xlsx?url';
import { useApp } from '../estado/AppEstado';
import { dataHoraBr, hojeIso } from '../formato';
import { Botao } from './base';
import { IconeAlerta, IconeDownload } from './Icones';

/** Gera e baixa o .xlsx. O código de exportação só é carregado na hora. */
function useExportar() {
  const { base, dados, prefs, registrarBackup } = useApp();
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');

  const exportar = async () => {
    if (!base || !dados) return;
    setGerando(true);
    setErro('');
    try {
      const [{ exportarPlanilha }, resposta] = await Promise.all([import('../../data/exportarPlanilha'), fetch(urlModelo)]);
      if (!resposta.ok) throw new Error('Não achei o modelo da planilha.');
      // As abas visíveis recebem os dados (com as metas editadas); a aba oculta
      // guarda a cópia completa do app, para restaurar exatamente.
      const bytes = exportarPlanilha(new Uint8Array(await resposta.arrayBuffer()), base, { app: dados, edicaoOrcamento: prefs.edicaoOrcamento });
      const blob = new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: `ControleFinanceiro_backup_${hojeIso()}.xlsx` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      await registrarBackup();
    } catch (e) {
      console.error(e);
      setErro(e instanceof Error ? e.message : 'Não consegui gerar o backup.');
    } finally {
      setGerando(false);
    }
  };
  return { exportar, gerando, erro };
}

/** Cartão da tela Mais. */
export function CartaoBackup() {
  const { dados } = useApp();
  const { exportar, gerando, erro } = useExportar();
  const pendente = dados ? backupPendente(dados, new Date().toISOString(), 0) : false;
  return (
    <div className="space-y-2 text-sm">
      <p className="text-slate-600">
        Baixa uma cópia de tudo (inclusive o que você lançou no app) no formato da sua planilha. Abre no Excel e, importado
        aqui, restaura tudo exatamente como estava (por exemplo num celular novo). Guarde no Drive ou no computador.
      </p>
      <p className={pendente ? 'text-amber-700' : 'text-slate-500'}>
        {dados?.ultimoBackup ? `Último backup: ${dataHoraBr(dados.ultimoBackup)}.` : 'Você ainda não fez nenhum backup.'}
        {pendente && dados?.ultimoBackup && ' Há alterações depois dele.'}
      </p>
      <Botao className="w-full" desativado={gerando} aoTocar={exportar}>
        <IconeDownload width={18} height={18} /> {gerando ? 'Gerando…' : 'Baixar backup (.xlsx)'}
      </Botao>
      {erro && <p className="rounded-xl bg-red-50 p-3 text-gasto">{erro}</p>}
    </div>
  );
}

/** Aviso no Resumo quando o backup está atrasado (mais de 7 dias com alterações). */
export function LembreteBackup() {
  const { dados } = useApp();
  const { exportar, gerando, erro } = useExportar();
  if (!dados || !backupPendente(dados, new Date().toISOString())) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm" role="status">
      <IconeAlerta width={20} height={20} className="mt-0.5 shrink-0 text-amber-700" />
      <div className="flex-1">
        <p className="font-medium text-amber-800">Faça um backup</p>
        <p className="text-slate-600">Você tem alterações há mais de 7 dias sem cópia. Seus dados ficam só neste navegador.</p>
        {erro && <p className="mt-1 text-gasto">{erro}</p>}
      </div>
      <Botao variante="secundario" className="shrink-0 px-3" desativado={gerando} aoTocar={exportar}>
        {gerando ? '…' : 'Baixar'}
      </Botao>
    </div>
  );
}
