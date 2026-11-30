import { Link, Outlet, Route, Routes } from 'react-router-dom';
import Inicio from './Inicio.jsx';
import Produto from './Produto.jsx';
import Pagamento from './Pagamento.jsx';
import CadastroVendedor from './CadastroVendedor.jsx';
import CadastroProduto from './CadastroProduto.jsx';
import PainelVendedor from './PainelVendedor.jsx';
import { useVendedor, VendedorProvider } from './VendedorContexto.jsx';
function NotFound() {
  return <h1 className="text-2xl font-bold">Página não encontrada</h1>;
}

function Layout() {
  const { aviso } = useVendedor();
  return (
    <>
      <header className="border-b border-line bg-white">
        <nav aria-label="Navegação principal" className="mx-auto flex max-w-6xl flex-wrap gap-4 px-4 py-4 sm:px-6">
          <Link className="font-semibold text-brand-dark" to="/">Início</Link>
          <Link className="font-semibold text-brand-dark" to="/vendedor">Área do vendedor</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {aviso && <p className="mb-5 rounded-xl bg-amber-50 p-4 text-sm text-warning" role="status">{aviso}</p>}
        <Outlet />
      </main>
    </>
  );
}

export default function App() {
  return (
    // Disponibiliza o vendedor selecionado para as telas da aplicação.
    <VendedorProvider>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/produto/:productId" element={<Produto />} />
        <Route path="/pagamento/:productId" element={<Pagamento />} />
        <Route path="/cadastro-produto" element={<CadastroProduto />} />
        <Route element={<Layout />}>
          <Route path="/cadastro-vendedor" element={<CadastroVendedor />} />
          <Route path="/vendedor" element={<PainelVendedor />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </VendedorProvider>
  );
}
