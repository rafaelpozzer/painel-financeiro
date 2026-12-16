// Tela Mais: acesso às outras telas, importação, dados guardados e privacidade.
import { useState } from 'react';
import { Botao, Cartao, Chip, TituloSecao } from '../componentes/base';
import { BottomSheet } from '../componentes/BottomSheet';
import { BotaoDemo, BotaoImportar, DetalhesImportacao } from '../componentes/Importacao';
import { IconeDireita } from '../componentes/Icones';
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

export function TelaMais() {
  const { irPara, dados, erroImportacao, apagarDados } = useApp();
  const [detalhes, setDetalhes] = useState(false);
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
        </div>
        <p className="mt-2 text-xs text-slate-500">Importar de novo substitui todos os lançamentos. Metas editadas no app são mantidas.</p>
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
          Isso apaga deste aparelho os lançamentos importados e as preferências (inclusive metas editadas).
          Sua planilha não é afetada; você pode importá-la de novo depois.
        </p>
      </BottomSheet>
    </div>
  );
}
