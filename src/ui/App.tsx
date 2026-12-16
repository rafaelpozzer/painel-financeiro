// Estrutura do app: cabeçalho (período), tela atual e barra inferior.
import { useState } from 'react';
import { AvisoAtualizacao } from './componentes/AvisoAtualizacao';
import { BarraInferior } from './componentes/BarraInferior';
import { Cabecalho } from './componentes/Cabecalho';
import { BotaoDemo, BotaoImportar, FolhaEscolhaBackup, FolhaResumoImportacao } from './componentes/Importacao';
import { FolhasExtrato } from './componentes/ImportarExtrato';
import { Botao, EstadoVazio } from './componentes/base';
import { useApp } from './estado/AppEstado';
import { TelaAnalise } from './telas/Analise';
import { TelaEntrada } from './telas/Entrada';
import { TelaGastos } from './telas/Gastos';
import { TelaOrcamento } from './telas/Orcamento';
import { TelaPatrimonio } from './telas/Patrimonio';
import { TelaReceitas } from './telas/Receitas';
import { TelaMais } from './telas/Mais';
import { TelaMensal } from './telas/Mensal';
import { TelaResumo } from './telas/Resumo';


/** Primeiro acesso: importar a planilha OU começar do zero (sem planilha). */
function BoasVindas() {
  const { erroImportacao, comecarDoZero, importando } = useApp();
  const [erro, setErro] = useState<string | null>(null);
  const [comecando, setComecando] = useState(false);
  const comecar = async () => {
    setComecando(true);
    setErro(null);
    try {
      await comecarDoZero();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui começar.');
      setComecando(false);
    }
  };
  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-2xl font-bold text-marca">Painel Financeiro</h1>
      <p className="mt-3 text-slate-600">
        Veja para onde vai o seu dinheiro, compare períodos, acompanhe o orçamento e o patrimônio.
      </p>
      <p className="mt-3 rounded-xl bg-marca-clara p-3 text-sm text-teal-900">
        🔒 Seus dados ficam só neste aparelho. Nada é enviado para a internet.
      </p>

      <h2 className="mt-6 font-semibold">Como você quer começar?</h2>
      <div className="mt-3 space-y-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="font-medium">Já tenho a planilha</p>
          <p className="mt-1 text-sm text-slate-600">
            Importe a sua <b>ControleFinanceiro</b> (.xlsx) ou um backup feito pelo app. Tudo o que está nela vem junto.
          </p>
          <BotaoImportar className="mt-3 w-full" />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="font-medium">Começar do zero</p>
          <p className="mt-1 text-sm text-slate-600">
            Nunca usei a planilha. O app já vem com categorias (Supermercado, Transporte, Lazer, Salário…) e metas de
            orçamento prontas. Depois é só lançar os gastos ou importar o extrato do banco.
          </p>
          <Botao variante="secundario" className="mt-3 w-full" aoTocar={comecar} desativado={comecando || importando}>
            {comecando ? 'Preparando…' : 'Começar do zero'}
          </Botao>
        </section>
        <BotaoDemo />
      </div>
      {(erroImportacao || erro) && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-gasto">{erroImportacao || erro}</p>}
    </main>
  );
}

export function App() {
  const { carregando, erroCarregar, dados, tela } = useApp();
  if (carregando) return <EstadoVazio titulo="Carregando…" />;
  // Falha ao ler o que está guardado: NÃO mostra a tela de importar (importar
  // agora gravaria por cima dos seus dados). Normalmente tentar de novo resolve.
  if (erroCarregar) {
    return (
      <EstadoVazio
        titulo="Não consegui ler os dados guardados neste aparelho"
        texto={`Seus dados não foram apagados. Feche e abra o app de novo. Se continuar, avise com este erro: ${erroCarregar}`}
        acao={<Botao aoTocar={() => location.reload()}>Tentar de novo</Botao>}
      />
    );
  }
  if (!dados) return (<><BoasVindas /><FolhaResumoImportacao /><FolhaEscolhaBackup /></>);

  const conteudo = {
    resumo: <TelaResumo />,
    entrada: <TelaEntrada />,
    mensal: <TelaMensal />,
    patrimonio: <TelaPatrimonio />,
    analise: <TelaAnalise />,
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
      <FolhaEscolhaBackup />
      <FolhasExtrato />
      <AvisoAtualizacao />
    </div>
  );
}
