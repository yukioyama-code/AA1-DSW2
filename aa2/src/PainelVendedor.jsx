import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { consultarApi } from './api.js';
import { chaveFiltroAvisos, filtrosAvisos, lerPreferencia, salvarPreferencia } from './armazenamento.js';
import { EstadoVendedor } from './CadastroVendedor.jsx';
import { useVendedor } from './VendedorContexto.jsx';
import { imagemProduto } from './imagensProduto.js';
import { indicadoresEstoque, ordenarAvisos, situacaoEstoque, validarVendedor } from './vendedorRegras.js';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const data = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const acao = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-4 py-2 text-sm font-bold text-brand disabled:opacity-50';
const situacoes = {
  disponivel: { nome: 'Disponível', classe: 'bg-emerald-50 text-success' },
  baixo: { nome: 'Estoque baixo', classe: 'bg-amber-50 text-warning' },
  indisponivel: { nome: 'Indisponível', classe: 'bg-red-50 text-red-700' },
};

// Busca uma lista na API e controla carregamento, erro e nova tentativa.
function useConsulta(caminho) {
  const [resultado, setResultado] = useState({ status: 'carregando', dados: [] });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    consultarApi(caminho, { signal: controller.signal })
      .then(dados => setResultado({ status: 'pronto', dados }))
      .catch(erro => {
        if (erro.name !== 'AbortError') setResultado({ status: 'erro', dados: [], erro: erro.message });
      });
    return () => controller.abort();
  }, [caminho, tentativa]);
  function atualizar() {
    setResultado({ status: 'carregando', dados: [] });
    setTentativa(anterior => anterior + 1);
  }
  function substituir(dados) {
    setResultado(anterior => ({ status: 'pronto', dados: typeof dados === 'function' ? dados(anterior.dados) : dados }));
  }
  return { ...resultado, atualizar, substituir };
}

function FalhaConsulta({ consulta }) {
  return (
    <div className="mt-4">
      <p className="text-sm text-red-700" role="alert">{consulta.erro}</p>
      <button className={`${acao} mt-3`} type="button" onClick={consulta.atualizar}>Tentar novamente</button>
    </div>
  );
}

// Exibe os totais calculados a partir dos produtos recebidos.
function Indicadores({ consulta }) {
  if (consulta.status !== 'pronto') return null;
  const totais = indicadoresEstoque(consulta.dados);
  return (
    // Os cartões passam de uma para duas e quatro colunas conforme a tela.
    <section aria-label="Resumo do estoque" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[
        ['Produtos cadastrados', totais.produtos, 'text-ink'],
        ['Unidades em estoque', totais.unidades, 'text-ink'],
        ['Produtos com estoque baixo', totais.baixos, 'text-warning'],
        ['Produtos indisponíveis', totais.indisponiveis, 'text-red-700'],
      ].map(([titulo, valor, cor]) => (
        <article key={titulo} className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-muted">{titulo}</h2>
          <p className={`mt-2 text-3xl font-black ${cor}`}>{valor}</p>
        </article>
      ))}
    </section>
  );
}

// Envia a quantidade total disponível na prateleira.
function AjusteEstoque({ produto, aoSalvar }) {
  const trava = useRef(false);
  const [salvando, setSalvando] = useState(false);
  const [retorno, setRetorno] = useState(null);
  const idCampo = `estoque-${produto.id}`;

  async function salvar(evento) {
    evento.preventDefault();
    if (trava.current) return;
    const valor = new FormData(evento.currentTarget).get('estoque');
    const estoque = /^\d+$/.test(valor) ? Number(valor) : NaN;
    if (!Number.isSafeInteger(estoque)) {
      setRetorno({ erro: 'Informe uma quantidade inteira a partir de zero.' });
      return;
    }
    trava.current = true;
    setSalvando(true);
    setRetorno(null);
    try {
      const atualizado = await consultarApi(`/produtos/${encodeURIComponent(produto.id)}/estoque`, {
        method: 'PATCH',
        body: JSON.stringify({ vendedorId: produto.vendedorId, estoque, estoqueAnterior: produto.estoque }),
      });
      aoSalvar(atualizado);
      setRetorno({ sucesso: 'Estoque atualizado.' });
    } catch (erro) {
      setRetorno({ erro: erro.message });
    } finally {
      trava.current = false;
      setSalvando(false);
    }
  }

  return (
    <form className="w-full" onSubmit={salvar} noValidate>
      <label className="block text-sm font-bold" htmlFor={idCampo}>Quantidade em estoque</label>
      <div className="mt-2 flex flex-wrap gap-2">
        <input key={produto.estoque} className="min-h-11 w-28 rounded-xl border border-line bg-white px-3"
          id={idCampo} name="estoque" type="number" min="0" step="1" required defaultValue={produto.estoque}
          disabled={salvando} onChange={() => setRetorno(null)} aria-describedby={idCampo + '-feedback'} />
        <button className={acao} type="submit" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar estoque'}</button>
      </div>
      <div id={idCampo + '-feedback'} className="mt-2 text-sm">
        {retorno?.erro && <p className="text-red-700" role="alert">{retorno.erro}</p>}
        {retorno?.sucesso && <p className="text-success" role="status">{retorno.sucesso}</p>}
      </div>
    </form>
  );
}

// Lista os produtos com preço, estoque e link para a página pública.
function Produtos({ consulta }) {
  return (
    <section aria-labelledby="produtos-titulo" className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <h2 id="produtos-titulo" className="text-xl font-black">Produtos</h2>
      <p className="mt-1 text-sm text-muted">Quantidades estimadas pelos registros da vendinha.</p>
      {consulta.status === 'carregando' && <p className="mt-4" role="status">Carregando produtos…</p>}
      {consulta.status === 'erro' && <FalhaConsulta consulta={consulta} />}
      {consulta.status === 'pronto' && !consulta.dados.length && <p className="mt-5 rounded-xl bg-surface p-4 text-sm text-muted">Este vendedor ainda não possui produtos cadastrados.</p>}
      {consulta.status === 'pronto' && (
        <ul className="mt-4 divide-y divide-line">
          {consulta.dados.map(produto => {
            const situacao = situacoes[situacaoEstoque(produto)];
            const foto = imagemProduto(produto.imagem);
            return (
              <li key={produto.id} className="flex flex-wrap items-center gap-3 py-4">
                {foto && <img className="size-14 shrink-0 rounded-xl object-cover" src={foto} alt="" />}
                <div className="min-w-0 flex-1 basis-36">
                  <Link className="break-words font-extrabold text-brand underline underline-offset-4" to={`/produto/${encodeURIComponent(produto.id)}`}>{produto.nome}</Link>
                  <p className="mt-1 text-sm text-muted">{produto.estoque} {produto.estoque === 1 ? 'unidade' : 'unidades'} · {moeda.format(produto.precoCentavos / 100)}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${situacao.classe}`}>{situacao.nome}</span>
                <AjusteEstoque produto={produto} aoSalvar={atualizado => {
                  consulta.substituir(lista => lista.map(item => item.id === atualizado.id ? atualizado : item));
                }} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Avisos({ vendedorId, consulta, aoConferir }) {
  // Recupera o último filtro escolhido para este vendedor.
  const [inicial] = useState(() => lerPreferencia(chaveFiltroAvisos(vendedorId), 'todos', valor => filtrosAvisos.includes(valor)));
  const [filtro, setFiltro] = useState(inicial.valor);
  const [avisoStorage, setAvisoStorage] = useState(inicial.aviso);
  const [conferindo, setConferindo] = useState(null);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const trava = useRef(false);
  const feedback = useRef(null);
  const avisos = ordenarAvisos(consulta.dados);
  const pendentes = avisos.filter(aviso => aviso.situacao === 'pendente').length;
  const exibidos = avisos.filter(aviso => filtro === 'todos' || aviso.situacao === (filtro === 'pendentes' ? 'pendente' : 'conferido'));

  // Registra a conferência na API sem alterar o estoque do produto.
  async function conferir(id) {
    if (trava.current) return;
    trava.current = true;
    aoConferir(true);
    setConferindo(id);
    setErro('');
    setMensagem('');
    try {
      const atualizado = await consultarApi(`/avisosEstoque/${encodeURIComponent(id)}/conferencia`, { method: 'POST', body: JSON.stringify({ vendedorId }) });
      consulta.substituir(consulta.dados.map(aviso => aviso.id === id ? atualizado : aviso));
      setMensagem('Aviso marcado como conferido. O estoque não foi alterado.');
      feedback.current?.focus();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      trava.current = false;
      aoConferir(false);
      setConferindo(null);
    }
  }

  return (
    <section aria-labelledby="avisos-titulo" className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6" aria-busy={consulta.status === 'carregando'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="avisos-titulo" className="text-xl font-black">Avisos de estoque</h2>
        {consulta.status === 'pronto' && <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-warning" aria-live="polite">{pendentes} {pendentes === 1 ? 'pendente' : 'pendentes'}</span>}
      </div>
      <p className="mt-2 text-sm leading-6 text-muted">Confira as quantidades encontradas pelos compradores. Marcar como conferido mantém o histórico e não altera o estoque.</p>
      <label className="mt-4 block text-sm font-bold" htmlFor="avisos-filtro">Exibir avisos</label>
      <select id="avisos-filtro" value={filtro} onChange={e => {
        setFiltro(e.target.value);
        // Lembra o filtro para a próxima abertura do painel.
        setAvisoStorage(salvarPreferencia(chaveFiltroAvisos(vendedorId), e.target.value));
        setMensagem('');
      }} className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-3">
        <option value="todos">Todos</option><option value="pendentes">Pendentes</option><option value="conferidos">Conferidos</option>
      </select>
      {avisoStorage && <p className="mt-3 text-sm text-warning" role="status">{avisoStorage}</p>}
      <p className="mt-3 text-sm text-red-700" role="alert">{erro}</p>
      <p ref={feedback} tabIndex={-1} className="mt-2 text-sm font-bold text-success" role="status">{mensagem}</p>
      {consulta.status === 'carregando' && <p className="mt-4" role="status">Carregando avisos…</p>}
      {consulta.status === 'erro' && <FalhaConsulta consulta={consulta} />}
      {consulta.status === 'pronto' && !exibidos.length && <p className="mt-4 rounded-xl bg-surface p-4 text-sm text-muted">{avisos.length ? 'Nenhum aviso corresponde ao filtro selecionado.' : 'Nenhum aviso de estoque recebido.'}</p>}
      {consulta.status === 'pronto' && (
        <ul className="mt-4 space-y-4">
          {exibidos.map(aviso => (
            <li key={aviso.id} className="rounded-xl border border-line bg-surface p-4">
              <h3 className="break-words font-extrabold">{aviso.produtoNome}</h3>
              <p className="mt-1 text-sm font-bold text-brand">{aviso.situacao === 'conferido' ? 'Conferido' : 'Pendente'}</p>
              <p className="mt-2 text-sm leading-6">Estoque exibido no envio: {aviso.estoqueExibido} unidades · Quantidade encontrada: {aviso.quantidadeEncontrada} unidades</p>
              {aviso.observacao && <p className="mt-2 break-words whitespace-pre-wrap text-sm text-muted">{aviso.observacao}</p>}
              <p className="mt-2 text-xs text-muted">Enviado em {data.format(new Date(aviso.criadoEm))}</p>
              {aviso.conferidoEm && <p className="mt-1 text-xs text-muted">Conferido em {data.format(new Date(aviso.conferidoEm))}</p>}
              {aviso.situacao === 'pendente' && <button className={`${acao} mt-3`} type="button" disabled={!!conferindo} onClick={() => conferir(aviso.id)} aria-label={`Marcar aviso de ${aviso.produtoNome} como conferido`}>{conferindo === aviso.id ? 'Conferindo…' : 'Marcar como conferido'}</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ConteudoPainel({ vendedor }) {
  const { trocar } = useVendedor();
  const navegar = useNavigate();
  const { state } = useLocation();
  // Consulta somente os produtos e avisos do vendedor selecionado.
  const produtos = useConsulta(`/produtos?vendedorId=${encodeURIComponent(vendedor.id)}`);
  const avisos = useConsulta(`/avisosEstoque?vendedorId=${encodeURIComponent(vendedor.id)}`);
  const [conferindo, setConferindo] = useState(false);
  const cadastroIncompleto = Object.keys(validarVendedor(vendedor).erros).length > 0;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-bold text-brand">PAINEL DO VENDEDOR</p>
          <h1 className="mt-1 text-3xl font-black">Visão geral</h1>
          <p className="mt-2 break-words text-muted">Olá, {vendedor.nome}. Acompanhe sua vendinha.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white" to="/cadastro-produto">Cadastrar produto</Link>
          {/* <button className={acao} type="button" disabled={conferindo || produtos.status === 'carregando' || avisos.status === 'carregando'} onClick={() => { produtos.atualizar(); avisos.atualizar(); }}>Atualizar painel</button> */}
          <Link className={acao} to="/cadastro-vendedor">Editar cadastro</Link>
          <button className={acao} type="button" onClick={() => { trocar(); navegar('/cadastro-vendedor'); }}>Sair</button>
        </div>
      </div>
      {state?.produtoCadastrado && <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm font-bold text-success" role="status">Produto {state.produtoCadastrado} cadastrado.</p>}
      {cadastroIncompleto && <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-warning">Complete os dados Pix desta vendinha em <Link className="font-bold underline" to="/cadastro-vendedor">Editar cadastro</Link> para gerar o código de pagamento dos produtos.</p>}
      <Indicadores consulta={produtos} />
      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Produtos consulta={produtos} />
        <Avisos vendedorId={vendedor.id} consulta={avisos} aoConferir={setConferindo} />
      </div>
    </>
  );
}

// Sem vendedor selecionado, encaminha para o cadastro.
export default function PainelVendedor() {
  const { vendedor, status } = useVendedor();
  if (status === 'vazio') return <Navigate to="/cadastro-vendedor" replace />;
  if (status === 'carregando' || status === 'erro') return <EstadoVendedor />;
  return <ConteudoPainel key={vendedor.id} vendedor={vendedor} />;
}
