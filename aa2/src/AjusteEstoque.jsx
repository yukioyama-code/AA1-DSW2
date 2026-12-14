import { useState } from 'react';
import { consultarApi } from './api.js';
import { validarAjuste } from './ajusteEstoque.js';

const campo = 'mt-1 block w-full rounded-xl border border-line bg-white p-3';

export default function AjusteEstoque({ produto, cancelar, concluir, atualizar }) {
  const [total, setTotal] = useState('');
  const [erro, setErro] = useState('');
  const [conflito, setConflito] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const estoqueNovo = total === '' ? NaN : Number(total);
  const mensagem = validarAjuste(produto.estoque, estoqueNovo);

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando || conflito || mensagem) return;
    setSalvando(true);
    setErro('');
    try {
      const ajuste = await consultarApi('/ajustesEstoque', {
        method: 'POST',
        body: JSON.stringify({
          produtoId: produto.id, vendedorId: produto.vendedorId,
          estoqueAnterior: produto.estoque, estoqueNovo,
        }),
      });
      concluir(ajuste);
    } catch (falha) {
      setErro(falha.message);
      setConflito(falha.status === 409);
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="w-full rounded-xl bg-surface p-4 text-sm" aria-label={`Ajustar estoque de ${produto.nome}`}>
      <fieldset disabled={salvando || conflito}>
        <label>Novo total em estoque
          <input className={campo} type="number" min="0" step="1" required value={total} onChange={e => setTotal(e.target.value)} />
        </label>
      </fieldset>
      <p className="my-3" aria-live="polite">
        {total === '' ? 'Informe o total após o ajuste.' : mensagem}
      </p>
      {erro && <p className="mb-3 text-red-700" role="alert">{erro}</p>}
      <div className="flex flex-wrap gap-3 font-bold">
        {conflito ? <button type="button" onClick={atualizar}>Atualizar painel</button> :
          <button className="min-h-11 rounded-xl bg-brand px-4 text-white disabled:opacity-50" disabled={salvando || !!mensagem}>
            {salvando ? 'Salvando…' : 'Salvar ajuste'}
          </button>}
        <button type="button" disabled={salvando} onClick={cancelar}>Cancelar</button>
      </div>
    </form>
  );
}
