import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { consultarApi } from './api.js';
import { imagemProduto } from './imagensProduto.js';
import { calcularPagamento, gerarCodigoPix } from './pagamentoPix.js';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function CopiaECola({ codigo }) {
  const campo = useRef(null);
  const [status, setStatus] = useState('');

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setStatus('Código Pix copiado!');
    } catch {
      campo.current?.focus();
      campo.current?.select();
      setStatus('O código foi selecionado. Use Ctrl+C ou a opção Copiar do navegador.');
    }
  }

  return (
    <div className="rounded-2xl bg-surface p-4">
      <label className="text-xs font-bold uppercase tracking-wide text-muted" htmlFor="pix-code">
        Código Pix Copia e Cola
      </label>
      <textarea
        ref={campo}
        className="mt-2 min-h-28 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm"
        id="pix-code" value={codigo} readOnly spellCheck={false}
      />
      <button
        className="mt-2 min-h-11 w-full rounded-lg bg-white px-3 py-2 text-sm font-extrabold text-brand shadow-sm"
        type="button" onClick={copiar}
      >
        Copiar código Pix
      </button>
      <p className="mt-2 text-sm font-bold text-brand-dark" role="status">{status}</p>
      <p className="mt-2 text-xs leading-5 text-muted">
        Confira o recebedor e o valor no aplicativo do banco antes de confirmar o Pix.
      </p>
    </div>
  );
}

function ConfirmarRetirada({ produto, quantidade, caminhoProduto }) {
  const tentativa = useRef(null);
  const enviando = useRef(false);
  const [pendente, setPendente] = useState(false);
  const [venda, setVenda] = useState(null);
  const [erro, setErro] = useState('');

  async function confirmar() {
    if (enviando.current || venda) return;
    enviando.current = true;
    setPendente(true);
    setErro('');
    try {
      // Reutiliza o ID se for preciso reenviar a confirmação.
      tentativa.current ??= crypto.randomUUID();
      const resultado = await consultarApi('/vendas', {
        method: 'POST',
        body: JSON.stringify({
          tentativaId: tentativa.current,
          produtoId: produto.id,
          quantidade,
          precoUnitarioCentavos: produto.precoCentavos,
        }),
      });
      setVenda(resultado);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      enviando.current = false;
      setPendente(false);
    }
  }

  if (venda) {
    return (
      <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="font-extrabold text-success" role="status">Retirada registrada. O vendedor confere e ajusta o estoque pelo painel.</p>
        <Link className="mt-3 inline-block font-bold text-brand" to={caminhoProduto}>Voltar ao produto</Link>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <button className="min-h-13 w-full rounded-xl bg-success px-5 font-extrabold text-white disabled:opacity-50"
        type="button" onClick={confirmar} disabled={pendente}>
        {pendente ? 'Registrando retirada…' : 'Já realizei o pagamento'}
      </button>
      <p className="mt-2 text-xs text-muted">Ao confirmar, você declara o pagamento e registra a retirada. O vendedor verifica o Pix e ajusta o estoque.</p>
      {erro && <p className="mt-2 text-sm font-bold text-red-700" role="alert">{erro}</p>}
    </div>
  );
}

function ResumoPagamento({ produto, vendedor, quantidade, totalCentavos }) {
  const foto = imagemProduto(produto.imagem);
  const total = moeda.format(totalCentavos / 100);
  let codigo;
  let erroPix;
  try {
    codigo = gerarCodigoPix(vendedor, totalCentavos);
  } catch (erro) {
    erroPix = erro.message;
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line pb-5">
        {foto && <img className="size-16 rounded-xl object-cover" src={foto} alt="" />}
        <div className="min-w-0 flex-1">
          <h1 className="font-extrabold">{produto.nome}</h1>
          <p className="text-sm text-muted">
            {quantidade} {quantidade === 1 ? 'unidade' : 'unidades'} · {vendedor.nome}
          </p>
        </div>
        <strong className="text-lg">{total}</strong>
      </div>
      <div className="py-6 text-center">
        <h2 className="text-2xl font-black">Pix Copia e Cola</h2>
        {codigo && (
          <p className="mt-2 text-sm leading-6 text-muted">
            Copie o código abaixo e cole na opção Pix Copia e Cola do aplicativo do seu banco.
          </p>
        )}
        <p className="mt-5 text-3xl font-black text-brand">{total}</p>
      </div>
      {codigo ? (
        <>
          <CopiaECola codigo={codigo} />
          <ConfirmarRetirada produto={produto} quantidade={quantidade} caminhoProduto={`/produto/${encodeURIComponent(produto.id)}`} />
        </>
      ) : (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-warning" role="alert">{erroPix}</p>
      )}
    </>
  );
}

function ConsultaPagamento({ productId, quantidade }) {
  const [resultado, setResultado] = useState(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!Number.isSafeInteger(quantidade) || quantidade < 1) return;
    const controller = new AbortController();
    const opcoes = { signal: controller.signal };

    async function carregar() {
      try {
        const produto = await consultarApi(`/produtos/${encodeURIComponent(productId)}`, opcoes);
        // Usa o preço e o estoque retornados pela API.
        const totalCentavos = calcularPagamento(produto, quantidade);
        const vendedor = await consultarApi(`/vendedores/${encodeURIComponent(produto.vendedorId)}`, opcoes);
        if (!controller.signal.aborted) setResultado({ produto, vendedor, totalCentavos });
      } catch (erro) {
        if (controller.signal.aborted) return;
        const mensagem = erro.status === 404
          ? 'Produto ou vendedor não encontrado.'
          : erro.message;
        setResultado({ mensagem });
      }
    }

    carregar();
    return () => controller.abort();
  }, [productId, quantidade, tentativa]);

  if (!Number.isSafeInteger(quantidade) || quantidade < 1) {
    return <p role="alert">Volte ao produto e selecione uma quantidade válida.</p>;
  }
  if (!resultado) return <p role="status">Carregando pagamento…</p>;
  if (resultado.mensagem) {
    return (
      <>
        <p role="alert">{resultado.mensagem}</p>
        <button className="mt-2 font-bold text-brand underline" type="button" onClick={() => {
          setResultado(null);
          setTentativa(anterior => anterior + 1);
        }}>Tentar novamente</button>
      </>
    );
  }
  return <ResumoPagamento {...resultado} quantidade={quantidade} />;
}

export default function Pagamento() {
  const { productId } = useParams();
  const [params] = useSearchParams();
  const valor = params.get('quantidade') ?? '';
  const quantidade = /^\d+$/.test(valor) ? Number(valor) : NaN;

  return (
    <>
      <header className="border-b border-line bg-white">
        <nav aria-label="Navegação do pagamento" className="mx-auto flex h-16 max-w-md items-center px-4">
          <Link className="font-bold text-brand" to={`/produto/${encodeURIComponent(productId)}`}>← Produto</Link>
          <strong className="mx-auto pr-12">Pagamento</strong>
        </nav>
      </header>
      <main className="mx-auto max-w-md px-4 pb-10 pt-5">
        <section className="rounded-[1.75rem] border border-line bg-white p-5 shadow-card">
          <ConsultaPagamento key={JSON.stringify([productId, valor])} productId={productId} quantidade={quantidade} />
        </section>
        <p className="mt-5 text-center text-xs leading-5 text-muted">
          Este sistema funciona com base na confiança entre comprador e vendedor.
        </p>
      </main>
    </>
  );
}
