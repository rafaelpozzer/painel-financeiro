// Tela Mais: acesso às outras telas, backup, importação, aparência e privacidade.
import { useState } from 'react';
import { Botao, Cartao, Chip, TituloSecao } from '../componentes/base';
import { CartaoBackup } from '../componentes/Backup';
import { BottomSheet } from '../componentes/BottomSheet';
import { BotaoDemo, BotaoImportar, DetalhesImportacao } from '../componentes/Importacao';
import { IconeDireita } from '../componentes/Icones';
import { GerenciarCategorias, GerenciarContas, GerenciarRegras } from '../componentes/Organizar';
import { GerenciarRecorrentes } from '../componentes/Recorrentes';
import { useApp, type Tela } from '../estado/AppEstado';
import { dataHoraBr } from '../formato';
import { useEscolhaTema, type EscolhaTema } from '../tema';

const TEMAS: { valor: EscolhaTema; nome: string }[] = [
  { valor: 'sistema', nome: 'Igual ao celular' },
  { valor: 'claro', nome: 'Claro' },
  { valor: 'escuro', nome: 'Escuro' },
];

const ATALHOS: { tela: Tela; nome: string; descricao: string }[] = [
  { tela: 'gastos', nome: 'Para onde vai o dinheiro', descricao: 'Gastos por tipo e categoria' },
  { tela: 'receitas', nome: 'Receitas', descricao: 'Fontes e renda extra' },
  { tela: 'orcamento', nome: 'Orçamento', descricao: 'Planejado × realizado' },
];

type Organizar = 'recorrentes' | 'regras' | 'categorias' | 'contas';
const ORGANIZAR: { chave: Organizar; nome: string; descricao: string }[] = [
  { chave: 'recorrentes', nome: 'Lançamentos recorrentes', descricao: 'Aluguel, assinaturas, salário: aviso todo mês' },
  { chave: 'regras', nome: 'Regras do extrato', descricao: '"Descrição contém X" → categoria' },
  { chave: 'categorias', nome: 'Categorias', descricao: 'Renomear, mudar tipo, arquivar, apagar' },
  { chave: 'contas', nome: 'Contas do patrimônio', descricao: 'Renomear, arquivar, apagar' },
];

export function TelaMais() {
  const { irPara, dados, erroImportacao, apagarDados, armazenamentoProtegido, podeDesfazerImportacao, desfazerImportacao } = useApp();
  const [detalhes, setDetalhes] = useState(false);
  const [organizar, setOrganizar] = useState<Organizar | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const [tema, setTema] = useEscolhaTema();
  const resumo = dados!.resumo;

  return (
    <div className="space-y-4">
      <Cartao className="p-0" rotulo="Outras telas">
        <ul className="divide-y divide-slate-100">
          {ATALHOS.map((a) => (
            <li key={a.tela}>
              <button className="flex w-full items-center justify-between px-4 py-3.5 text-left active:bg-slate-50" onClick={() => irPara(a.tela)}>
                <span><span className="block font-medium">{a.nome}</span><span className="text-sm text-slate-500">{a.descricao}</span></span>
                <IconeDireita className="text-slate-400" />
              </button>
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao className="p-0" rotulo="Organizar">
        <p className="px-4 pt-3 text-xs font-semibold uppercase text-slate-500">Organizar</p>
        <ul className="divide-y divide-slate-100">
          {ORGANIZAR.map((o) => (
            <li key={o.chave}>
              <button className="flex w-full items-center justify-between px-4 py-3.5 text-left active:bg-slate-50" onClick={() => setOrganizar(o.chave)}>
                <span><span className="block font-medium">{o.nome}</span><span className="text-sm text-slate-500">{o.descricao}</span></span>
                <IconeDireita className="text-slate-400" />
              </button>
            </li>
          ))}
        </ul>
      </Cartao>
      <BottomSheet aberto={organizar !== null} titulo={ORGANIZAR.find((o) => o.chave === organizar)?.nome ?? ''} aoFechar={() => setOrganizar(null)}>
        {organizar === 'recorrentes' && <GerenciarRecorrentes />}
        {organizar === 'regras' && <GerenciarRegras />}
        {organizar === 'categorias' && <GerenciarCategorias />}
        {organizar === 'contas' && <GerenciarContas />}
      </BottomSheet>

      <Cartao rotulo="Backup">
        <TituloSecao>Backup</TituloSecao>
        <CartaoBackup />
        <p className={`mt-3 rounded-xl p-3 text-xs ${armazenamentoProtegido ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
          {armazenamentoProtegido
            ? 'Armazenamento protegido: o navegador não apaga os dados sozinho, nem com o celular sem espaço.'
            : 'Armazenamento não protegido: com o celular sem espaço, o navegador pode apagar os dados do app. Instale o app (Adicionar à tela inicial) e mantenha o backup em dia.'}
        </p>
      </Cartao>

      <Cartao rotulo="Planilha">
        <TituloSecao>Planilha</TituloSecao>
        <p className="text-sm text-slate-600">
          Última importação: <b>{dataHoraBr(resumo.importadoEm)}</b> ({resumo.arquivo}), {resumo.nLancamentos} lançamentos
          {resumo.avisos.length > 0 && <>, <span className="text-amber-700">{resumo.avisos.length} aviso(s)</span></>}.
        </p>
        <button className="mt-1 text-sm font-medium text-marca" onClick={() => setDetalhes(true)}>Ver resumo da importação</button>
        <div className="mt-3 flex flex-col gap-2">
          <BotaoImportar texto="Importar planilha atualizada" className="w-full" />
          <BotaoDemo />
          {podeDesfazerImportacao && (
            <Botao variante="secundario" className="w-full" aoTocar={() => void desfazerImportacao()}>Desfazer a última importação</Botao>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Importar de novo <b>mescla</b>: só entram lançamentos que ainda não estão no app. O que você lançou, corrigiu ou
          apagou aqui é mantido, assim como os meses de patrimônio e as metas editados no app. Linhas apagadas ou
          corrigidas no Excel aparecem no resumo para você remover. Lançar a mesma coisa no app e no Excel faz ela
          aparecer duas vezes. Um backup do app pode ser restaurado (substitui tudo) ou mesclado.
        </p>
        {erroImportacao && <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-gasto">{erroImportacao}</p>}
      </Cartao>

      <Cartao rotulo="Aparência">
        <TituloSecao>Aparência</TituloSecao>
        <div className="flex flex-wrap gap-2">
          {TEMAS.map((t) => <Chip key={t.valor} ativo={tema === t.valor} aoTocar={() => setTema(t.valor)}>{t.nome}</Chip>)}
        </div>
      </Cartao>

      <Cartao rotulo="Privacidade">
        <TituloSecao>Privacidade</TituloSecao>
        <p className="text-sm text-slate-600">
          🔒 Seus dados ficam só neste aparelho (armazenamento do navegador). O app não tem servidor, não usa
          analytics e não carrega nada de terceiros.
        </p>
        <Botao variante="perigo" className="mt-3 w-full" aoTocar={() => setConfirmarApagar(true)}>Apagar dados do aparelho</Botao>
      </Cartao>

      <BottomSheet aberto={detalhes} titulo="Resumo da importação" aoFechar={() => setDetalhes(false)}>
        <DetalhesImportacao resumo={resumo} />
      </BottomSheet>

      <BottomSheet aberto={confirmarApagar} titulo="Apagar dados?" aoFechar={() => setConfirmarApagar(false)}
        rodape={
          <div className="grid grid-cols-2 gap-2">
            <Botao variante="secundario" aoTocar={() => setConfirmarApagar(false)}>Cancelar</Botao>
            <Botao variante="perigo" aoTocar={() => { setConfirmarApagar(false); void apagarDados(); }}>Apagar tudo</Botao>
          </div>
        }>
        <p className="text-sm text-slate-600">
          Isso apaga deste aparelho todos os dados: lançamentos (inclusive os feitos no app), patrimônio, categorias e
          preferências. O que foi lançado no app só volta se você tiver um backup. Sua planilha original não é afetada.
        </p>
      </BottomSheet>
    </div>
  );
}
