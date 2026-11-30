import { createContext, useContext, useEffect, useState } from 'react';
import { consultarApi } from './api.js';
import { chaveVendedorAtivo, lerPreferencia, salvarPreferencia } from './armazenamento.js';

const Contexto = createContext(null);

// Compartilha o vendedor selecionado entre as telas.
export function VendedorProvider({ children }) {
  // O navegador guarda apenas o identificador do vendedor.
  const [inicial] = useState(() => lerPreferencia(chaveVendedorAtivo, null, valor => valor.trim().length > 0 && valor.length <= 200));
  const [id, setId] = useState(inicial.valor);
  const [resultado, setResultado] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [aviso, setAviso] = useState(inicial.aviso);

  // Busca os dados completos do vendedor na API.
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    consultarApi(`/vendedores/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(vendedor => setResultado({ id, vendedor, status: 'pronto' }))
      .catch(erro => {
        if (erro.name === 'AbortError') return;
        // Limpa a seleção se o vendedor não existir mais.
        if (erro.status === 404) {
          setId(null);
          setResultado(null);
          const falha = salvarPreferencia(chaveVendedorAtivo, null);
          setAviso(falha || 'O vendedor selecionado não existe mais. Cadastre um vendedor ou utilize a demonstração.');
        } else setResultado({ id, status: 'erro', erro: erro.message });
      });
    return () => controller.abort();
  }, [id, tentativa]);

  // Seleciona o vendedor e tenta lembrar essa escolha no navegador.
  function ativar(vendedor) {
    setAviso(salvarPreferencia(chaveVendedorAtivo, vendedor.id));
    setResultado({ id: vendedor.id, vendedor, status: 'pronto' });
    setId(vendedor.id);
  }

  // Remove a seleção sem excluir o cadastro da API.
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
