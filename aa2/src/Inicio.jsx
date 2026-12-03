import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { consultarApi } from './api.js';
import { imagemProduto } from './imagensProduto.js';

const produtoDemoId = 'cafe-coado';
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const passos = [
  ['Leia o QR físico', 'O código na etiqueta abre a página do produto no celular. Na demonstração, use o botão acima para abrir a página.'],
  ['Confira e pague', 'Escolha a quantidade e copie o código Pix do vendedor.'],
  ['Confira o estoque', 'Se a quantidade na prateleira for diferente da exibida, envie um aviso ao vendedor.'],
];

function ProdutoDemonstracao() {
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const opcoes = { signal: controller.signal };

    // Busca o exemplo e seu vendedor no JSON Server.
    async function carregar() {
      try {
        const produto = await consultarApi(`/produtos/${produtoDemoId}`, opcoes);
        const vendedor = await consultarApi(`/vendedores/${encodeURIComponent(produto.vendedorId)}`, opcoes);
        if (!controller.signal.aborted) setResultado({ produto, vendedor });
      } catch {
        if (!controller.signal.aborted) setResultado({ indisponivel: true });
      }
    }

    carregar();
    return () => controller.abort();
  }, []);

  const produto = resultado?.produto;
  const foto = imagemProduto(produto?.imagem ?? 'cafe.jpg');

  return (
    <article className="mx-auto w-full max-w-md rounded-[2rem] bg-brand-dark p-5 text-white shadow-2xl shadow-brand-dark/20">
      <p className="text-xs font-bold uppercase">Produto de demonstração</p>
      {foto && (
        <img className="mt-5 aspect-[4/3] w-full rounded-2xl object-cover" src={foto} alt={produto?.imagemAlt || (produto ? produto.nome : 'Xícara de café coado')} />
      )}
      {produto ? (
        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-bold uppercase text-blue-200">{produto.categoria}</p>
            <h2 className="mt-1 break-words text-2xl font-black">{produto.nome}</h2>
            <p className="mt-1 break-words text-sm text-blue-100">Vendido por {resultado.vendedor.nome}</p>
          </div>
          <strong className="text-2xl text-amber-300">{moeda.format(produto.precoCentavos / 100)}</strong>
        </div>
      ) : (
        <p className="mt-5 text-sm text-blue-100" role="status">
          {resultado?.indisponivel ? 'O produto de demonstração está indisponível.' : 'Carregando produto…'}
        </p>
      )}
    </article>
  );
}

export default function Inicio() {
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-line/80 bg-surface/95 backdrop-blur-xl">
        <nav className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6" aria-label="Navegação principal">
          <Link className="flex items-center gap-2.5 font-extrabold tracking-tight" to="/">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-white" aria-hidden="true">V</span>
            <span>Vendinha <small className="block text-xs font-bold uppercase tracking-widest text-muted">por confiança</small></span>
          </Link>
          <Link className="rounded-full bg-brand px-4 py-2 text-center text-sm font-bold text-white shadow-sm transition hover:bg-brand-dark" to="/vendedor">
            Área do vendedor
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:py-24">
          <div>
            <h1 className="max-w-xl text-4xl font-black leading-[1.02] tracking-[-.055em] sm:text-6xl">
              Pegue o produto. Leia o QR. <span className="text-brand">Pague direto.</span>
            </h1>
            <p className="mt-5 max-w-xl leading-7 text-muted sm:text-lg">
              Uma plataforma para vendinhas autônomas. O comprador paga via Pix e o vendedor acompanha produtos e estoque.
            </p>
            <div className="mt-7 grid gap-3 sm:flex">
              <Link
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand px-5 font-extrabold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-dark"
                to={`/produto/${produtoDemoId}`}
              >
                Simular leitura do QR
              </Link>
            </div>
          </div>
          <ProdutoDemonstracao />
        </section>

        <section className="bg-white py-16" aria-labelledby="como-funciona">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="como-funciona" className="text-3xl font-black tracking-tight">Como funciona</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {passos.map(([titulo, descricao], indice) => (
                <li className="rounded-2xl border border-line p-5" key={titulo}>
                  <span className="grid size-10 place-items-center rounded-xl bg-soft font-black text-brand" aria-hidden="true">{indice + 1}</span>
                  <h3 className="mt-4 text-lg font-extrabold">{titulo}</h3>
                  <p className="mt-2 leading-6 text-muted">{descricao}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="para-vendedores">
          <div className="rounded-[2rem] bg-brand-dark p-6 text-white sm:p-10 lg:flex lg:items-center lg:justify-between lg:gap-8">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-blue-200">Para quem vende</p>
              <h2 id="para-vendedores" className="mt-2 text-3xl font-black">Saiba o que precisa repor.</h2>
              <p className="mt-3 max-w-2xl leading-7 text-blue-100">
                Cadastre seus produtos, acompanhe as quantidades e confira os avisos de estoque no painel.
              </p>
            </div>
            <Link
              className="mt-6 inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-xl bg-white px-5 font-extrabold text-brand-dark lg:mt-0 lg:w-auto"
              to="/cadastro-vendedor"
            >
              Cadastro do vendedor
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-7 text-sm text-muted sm:flex-row sm:justify-between sm:px-6">
          <strong className="text-ink">Vendinha por Confiança</strong>
          <span>Desenvolvido por Carolina Nogai e Yuki Oyama</span>
        </div>
      </footer>
    </>
  );
}
