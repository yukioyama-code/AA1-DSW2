import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { consultarApi } from './api.js';
import { EstadoVendedor } from './CadastroVendedor.jsx';
import { limiteImagemProduto, precoEmCentavos, tiposImagemProduto, validarProduto } from './produtoRegras.js';
import { useVendedor } from './VendedorContexto.jsx';

const campo = 'mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-4 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

function Campo({ nome, titulo, erro, elemento: Elemento = 'input', children, ...atributos }) {
  return (
    <div>
      <label className="block text-sm font-extrabold" htmlFor={nome}>{titulo}</label>
      <Elemento
        {...atributos}
        className={Elemento === 'textarea' ? campo + ' min-h-28 py-3' : campo}
        id={nome} name={nome}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? nome + '-erro' : undefined}
      >{children}</Elemento>
      {erro && <p id={nome + '-erro'} className="mt-1 text-sm text-red-700">{erro}</p>}
    </div>
  );
}

function lerQuantidade(valor) {
  return /^\d+$/.test(valor) ? Number(valor) : NaN;
}

function lerImagem(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result);
    leitor.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    leitor.readAsDataURL(arquivo);
  });
}

// Exibe a prévia ilustrativa da etiqueta.
function EtiquetaProduto({ nome }) {
  return (
    <aside className="h-fit rounded-2xl bg-brand-dark p-5 text-center text-white shadow-card md:sticky md:top-20">
      <h2 className="text-xs font-black uppercase tracking-widest text-blue-200">Etiqueta do produto</h2>
      <div aria-hidden="true" className="qr-pattern mx-auto mt-5 grid size-44 place-items-center rounded-xl border-[10px] border-white">
        <span className="rounded bg-white px-2 py-1 text-xs font-black text-brand-dark">PRODUTO</span>
      </div>
      <p className="mt-5 break-words text-xl font-black">{nome.trim() || 'Nome do produto'}</p>
      <p className="mt-2 text-sm text-blue-100">Prévia ilustrativa da etiqueta</p>
    </aside>
  );
}

function FormularioProduto({ vendedor }) {
  const navegar = useNavigate();
  const trava = useRef(false);
  const campoImagem = useRef(null);
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState({});
  const [mensagem, setMensagem] = useState('');
  const [nome, setNome] = useState('');
  const [arquivo, setArquivo] = useState(null);
  const [previa, setPrevia] = useState('');

  useEffect(() => {
    if (!arquivo) return;
    const url = URL.createObjectURL(arquivo);
    setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  function selecionarImagem(evento) {
    const imagem = evento.target.files[0];
    const invalida = imagem && (!tiposImagemProduto.includes(imagem.type) || imagem.size > limiteImagemProduto || imagem.size === 0);
    setPrevia('');
    setArquivo(invalida ? null : imagem ?? null);
    setErros(anteriores => ({ ...anteriores, imagem: invalida ? 'Escolha uma imagem JPG, PNG ou WebP de até 2 MB.' : undefined }));
    if (invalida) evento.target.value = '';
  }

  function removerImagem() {
    campoImagem.current.value = '';
    setArquivo(null);
    setPrevia('');
    setErros(anteriores => ({ ...anteriores, imagem: undefined }));
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (trava.current) return;

    const valores = Object.fromEntries(new FormData(evento.currentTarget));
    // Converte os campos numéricos antes de validar.
    const validacao = validarProduto({
      ...valores,
      precoCentavos: precoEmCentavos(valores.precoCentavos),
      estoque: lerQuantidade(valores.estoque),
      estoqueMinimo: valores.estoqueMinimo === '' ? 0 : lerQuantidade(valores.estoqueMinimo),
      vendedorId: vendedor.id,
    });

    const campos = { ...validacao.erros, ...(erros.imagem ? { imagem: erros.imagem } : {}) };
    setErros(campos);
    setMensagem('');
    if (Object.keys(campos).length) {
      setMensagem('Confira os campos indicados.');
      return;
    }

    trava.current = true;
    setEnviando(true);
    try {
      const imagem = arquivo ? await lerImagem(arquivo) : undefined;
      const produto = await consultarApi('/produtos', {
        method: 'POST',
        body: JSON.stringify({ ...validacao.dados, imagem }),
      });
      navegar('/vendedor', { replace: true, state: { produtoCadastrado: produto.nome } });
    } catch (erro) {
      setErros(erro.campos ?? {});
      setMensagem(erro.message);
    } finally {
      trava.current = false;
      setEnviando(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
      <form className="rounded-2xl border border-line bg-white p-5 shadow-sm" noValidate onSubmit={salvar}>
        <p className="text-xs font-black uppercase tracking-widest text-brand">Informações do produto</p>
        <h1 className="mt-2 text-2xl font-black">Cadastre o que será vendido</h1>
        <p className="mt-2 text-sm text-muted">Vendedor: {vendedor.nome}</p>
        <fieldset disabled={enviando} className="mt-6 grid min-w-0 gap-5">
          <Campo nome="nome" titulo="Nome" required maxLength={80} value={nome} onChange={evento => setNome(evento.target.value)} erro={erros.nome} />
          <Campo nome="descricao" titulo="Descrição (opcional)" elemento="textarea" maxLength={500} erro={erros.descricao} />
          <div className="grid grid-cols-2 gap-3">
            <Campo nome="precoCentavos" titulo="Preço (R$)" required inputMode="decimal" placeholder="3,50" erro={erros.precoCentavos} />
            <Campo nome="estoque" titulo="Estoque inicial" required type="number" min="0" step="1" erro={erros.estoque} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo nome="categoria" titulo="Categoria" elemento="select" required erro={erros.categoria}>
              <option>Bebidas</option>
              <option>Doces</option>
              <option>Salgados</option>
            </Campo>
            <Campo nome="estoqueMinimo" titulo="Estoque mínimo (opcional)" type="number" min="0" step="1" erro={erros.estoqueMinimo} />
          </div>
          <div>
            <label className="block text-sm font-extrabold" htmlFor="product-image">Imagem (opcional)</label>
            <input
              ref={campoImagem} id="product-image" type="file" accept={tiposImagemProduto.join(',')} onChange={selecionarImagem}
              className="mt-2 block w-full rounded-xl border border-dashed border-line p-3 text-sm"
              aria-invalid={erros.imagem ? true : undefined} aria-describedby="product-image-feedback"
            />
            <p id="product-image-feedback" className={erros.imagem ? 'mt-1 text-sm text-red-700' : 'mt-1 text-sm text-muted'}>
              {erros.imagem || 'JPG, PNG ou WebP de até 2 MB.'}
            </p>
            {previa && <img className="mt-3 h-36 w-full rounded-xl object-cover" src={previa} alt="Prévia da imagem selecionada" />}
            {(arquivo || erros.imagem) && (
              <button className="mt-2 min-h-11 text-sm font-bold text-brand underline" type="button" onClick={removerImagem}>
                Continuar sem imagem
              </button>
            )}
          </div>
          {mensagem && <p className="text-sm font-bold text-red-700" role="alert">{mensagem}</p>}
          <button className="min-h-13 rounded-xl bg-brand px-5 font-extrabold text-white disabled:opacity-50" type="submit">
            {enviando ? 'Salvando…' : 'Salvar produto'}
          </button>
        </fieldset>
      </form>
      <EtiquetaProduto nome={nome} />
    </div>
  );
}

export default function CadastroProduto() {
  const { vendedor, status } = useVendedor();
  if (status === 'vazio') return <Navigate to="/cadastro-vendedor" replace />;
  if (status !== 'pronto') return <EstadoVendedor />;
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-white">
        <nav aria-label="Navegação do cadastro" className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link className="font-bold text-brand" to="/vendedor">← Painel</Link>
          <strong>Novo produto</strong><span className="w-12" aria-hidden="true" />
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-10 pt-6 sm:px-6">
        <FormularioProduto key={vendedor.id} vendedor={vendedor} />
      </main>
    </>
  );
}
