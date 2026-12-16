// Estrutura do app: cabeçalho (período), tela atual e barra inferior.
import { BarraInferior } from './componentes/BarraInferior';
import { Cabecalho } from './componentes/Cabecalho';
import { BotaoDemo, BotaoImportar, FolhaResumoImportacao } from './componentes/Importacao';
import { EstadoVazio } from './componentes/base';
import { useApp } from './estado/AppEstado';
import { TelaEntrada } from './telas/Entrada';
import { TelaGastos } from './telas/Gastos';
import { TelaOrcamento } from './telas/Orcamento';
import { TelaPatrimonio } from './telas/Patrimonio';
import { TelaReceitas } from './telas/Receitas';
import { TelaMais } from './telas/Mais';
import { TelaMensal } from './telas/Mensal';
import { TelaResumo } from './telas/Resumo';

function EmBreve({ nome, fase }: { nome: string; fase: number }) {
  return <EstadoVazio titulo={nome} texto={`Esta tela chega na Fase ${fase}.`} />;
}

function BoasVindas() {
  const { erroImportacao } = useApp();
  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-2xl font-bold text-marca">Painel Financeiro</h1>
      <p className="mt-3 text-slate-600">
        Importe a sua planilha <b>ControleFinanceiro</b> (.xlsx) para ver para onde vai o dinheiro, comparar
        períodos e acompanhar seu patrimônio.
      </p>
      <p className="mt-3 rounded-xl bg-marca-clara p-3 text-sm text-teal-900">
        🔒 Seus dados ficam só neste aparelho. Nada é enviado para a internet.
      </p>
      <div className="mt-6 flex flex-col gap-3">
        <BotaoImportar className="w-full" />
        <BotaoDemo />
      </div>
      {erroImportacao && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-gasto">{erroImportacao}</p>}
    </main>
  );
}

export function App() {
  const { carregando, dados, tela } = useApp();
  if (carregando) return <EstadoVazio titulo="Carregando…" />;
  if (!dados) return (<><BoasVindas /><FolhaResumoImportacao /></>);

  const conteudo = {
    resumo: <TelaResumo />,
    entrada: <TelaEntrada />,
    mensal: <TelaMensal />,
    patrimonio: <TelaPatrimonio />,
    analise: <EmBreve nome="Análise" fase={5} />,
    mais: <TelaMais />,
    gastos: <TelaGastos />,
    receitas: <TelaReceitas />,
    orcamento: <TelaOrcamento />,
  }[tela];

  return (
    <div className="min-h-full pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <Cabecalho />
      <main className="mx-auto max-w-3xl px-3 py-3">{conteudo}</main>
      <BarraInferior />
      <FolhaResumoImportacao />
    </div>
  );
}
