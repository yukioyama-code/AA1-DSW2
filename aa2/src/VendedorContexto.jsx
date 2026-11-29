import { createContext, useContext, useEffect, useState } from 'react';
import { consultarApi } from './api.js';
import { chaveVendedorAtivo, lerPreferencia, salvarPreferencia } from './armazenamento.js';

const Contexto = createContext(null);

export function VendedorProvider({ children }) {
  const [inicial] = useState(() => lerPreferencia(chaveVendedorAtivo, null, valor => valor.trim().length > 0 && valor.length <= 200));
  const [id, setId] = useState(inicial.valor);
  const [resultado, setResultado] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [aviso, setAviso] = useState(inicial.aviso);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    consultarApi(`/vendedores/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(vendedor => setResultado({ id, vendedor, status: 'pronto' }))
      .catch(erro => {
        if (erro.name === 'AbortError') return;
        if (erro.status === 404) {
          setId(null);
          setResultado(null);
          const falha = salvarPreferencia(chaveVendedorAtivo, null);
          setAviso(falha || 'O vendedor selecionado não existe mais. Cadastre um vendedor ou utilize a demonstração.');
        } else setResultado({ id, status: 'erro', erro: erro.message });
      });
    return () => controller.abort();
  }, [id, tentativa]);

  function ativar(vendedor) {
    setAviso(salvarPreferencia(chaveVendedorAtivo, vendedor.id));
    setResultado({ id: vendedor.id, vendedor, status: 'pronto' });
    setId(vendedor.id);
  }

  function trocar() {
    setAviso(salvarPreferencia(chaveVendedorAtivo, null));
    setId(null);
    setResultado(null);
  }

  function recarregar() {
    setResultado(null);
    setTentativa(anterior => anterior + 1);
  }

  const atual = id && resultado?.id === id ? resultado : null;
  return (
    <Contexto.Provider value={{ id, vendedor: atual?.vendedor, status: !id ? 'vazio' : atual?.status || 'carregando', erro: atual?.erro, aviso, ativar, trocar, recarregar }}>
      {children}
    </Contexto.Provider>
  );
}

export function useVendedor() {
  return useContext(Contexto);
}
