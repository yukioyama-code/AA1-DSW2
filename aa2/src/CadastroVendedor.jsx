import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { consultarApi } from './api.js';
import { useVendedor } from './VendedorContexto.jsx';
import { formatarCidade, mascararChavePix, tiposChavePix, validarVendedor } from './vendedorRegras.js';

const campo = 'mt-2 min-h-12 w-full rounded-xl border border-line bg-white px-3 focus-visible:outline-2 focus-visible:outline-brand';
const botao = 'min-h-12 rounded-xl bg-brand px-5 py-3 font-extrabold text-white disabled:opacity-50';

// Mostra o carregamento ou permite tentar novamente em caso de erro.
export function EstadoVendedor() {
  const { status, erro, recarregar } = useVendedor();
  return status === 'carregando' ? <p role="status">Carregando vendedor…</p> : (
    <div>
      <p role="alert" className="text-red-700">{erro}</p>
      <button className={`${botao} mt-4`} type="button" onClick={recarregar}>Tentar novamente</button>
    </div>
  );
}

function Formulario({ vendedor }) {
  const { ativar } = useVendedor();
  const navegar = useNavigate();
  // Na edição, preenche o formulário com os dados do vendedor.
  const [dados, setDados] = useState(() => ({ nome: vendedor?.nome || '', cidade: vendedor?.cidade || '', tipoChavePix: vendedor?.tipoChavePix || 'email', chavePix: vendedor?.chavePix || '' }));
  const [erros, setErros] = useState({});
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);
  const formulario = useRef(null);
  const tipo = tiposChavePix[dados.tipoChavePix] || tiposChavePix.email;

  function alterar(nome, valor) {
    setDados(anterior => ({ ...anterior, [nome]: valor }));
    setErros(anterior => ({ ...anterior, [nome]: '' }));
    setErro('');
  }

  // Coloca o foco no primeiro campo que precisa de correção.
  function mostrarErros(campos) {
    setErros(campos);
    formulario.current?.elements.namedItem(Object.keys(campos)[0])?.focus();
  }

  // Valida os campos e impede o envio repetido do formulário.
  async function salvar(evento) {
    evento.preventDefault();
    if (trava.current) return;
    const validacao = validarVendedor(dados);
    if (Object.keys(validacao.erros).length) {
      mostrarErros(validacao.erros);
      return;
    }
    trava.current = true;
    setOcupado(true);
    setErro('');
    try {
      // POST cria um cadastro; PATCH atualiza o cadastro existente.
      const salvo = await consultarApi(vendedor ? `/vendedores/${encodeURIComponent(vendedor.id)}` : '/vendedores', {
        method: vendedor ? 'PATCH' : 'POST', body: JSON.stringify(validacao.dados),
      });
      ativar(salvo);
      navegar('/vendedor');
    } catch (falha) {
      setErro(falha.message);
      if (falha.campos) mostrarErros(falha.campos);
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  }

  // Usa a Ana para demonstrar o painel com os dados já cadastrados.
  async function demonstracao() {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro('');
    try {
      ativar(await consultarApi('/vendedores/ana-martins'));
      navegar('/vendedor');
    } catch (falha) {
      setErro(falha.status === 404 ? 'A vendedora de demonstração não está disponível nesta base de dados.' : falha.message);
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  }

  return (
    <form ref={formulario} onSubmit={salvar} noValidate className="rounded-2xl border border-line bg-white p-5 shadow-card sm:p-8" aria-busy={ocupado}>
      <p className="text-xs font-black uppercase tracking-widest text-brand">Cadastro do vendedor</p>
      <h1 className="mt-2 text-2xl font-black">{vendedor ? 'Edite sua vendinha' : 'Configure sua vendinha'}</h1>
      <p className="mt-3 text-sm leading-6 text-muted">Informe os dados de quem receberá o Pix</p>
      <fieldset disabled={ocupado} className="mt-6 min-w-0 space-y-5">
        <div>
          <label className="block text-sm font-extrabold" htmlFor="seller-name">Nome do recebedor</label>
          <input id="seller-name" name="nome" className={campo} autoComplete="name" maxLength={25} required value={dados.nome} onChange={e => alterar('nome', e.target.value)} aria-invalid={!!erros.nome} aria-describedby="erro-nome" />
          <p id="erro-nome" className="mt-1 text-sm text-red-700">{erros.nome}</p>
        </div>
        <div>
          <label className="block text-sm font-extrabold" htmlFor="seller-city">Cidade do recebedor</label>
          <input id="seller-city" name="cidade" className={campo} autoComplete="address-level2" placeholder="São Carlos" maxLength={15} required value={dados.cidade} onChange={e => alterar('cidade', e.target.value)} onBlur={e => alterar('cidade', formatarCidade(e.target.value).trim())} aria-invalid={!!erros.cidade} aria-describedby="erro-cidade" />
          <p id="erro-cidade" className="mt-1 text-sm text-red-700">{erros.cidade}</p>
        </div>
        <div>
          <label className="block text-sm font-extrabold" htmlFor="pix-key-type">Tipo de chave Pix</label>
          <select id="pix-key-type" name="tipoChavePix" className={campo} value={dados.tipoChavePix} onChange={e => {
            setDados(anterior => ({ ...anterior, tipoChavePix: e.target.value, chavePix: '' }));
            setErros(anterior => ({ ...anterior, tipoChavePix: '', chavePix: '' }));
            setErro('');
          }} aria-invalid={!!erros.tipoChavePix} aria-describedby="erro-tipo">
            {Object.entries(tiposChavePix).map(([valor, configuracao]) => <option key={valor} value={valor}>{configuracao.nome}</option>)}
          </select>
          <p id="erro-tipo" className="mt-1 text-sm text-red-700">{erros.tipoChavePix}</p>
        </div>
        <div>
          <label className="block text-sm font-extrabold" htmlFor="seller-pix-key">Chave Pix</label>
          <input id="seller-pix-key" name="chavePix" className={campo} type={dados.tipoChavePix === 'email' ? 'email' : 'text'} inputMode={['cpf', 'cnpj', 'phone'].includes(dados.tipoChavePix) ? 'tel' : dados.tipoChavePix === 'email' ? 'email' : 'text'} autoCapitalize="none" spellCheck={false} maxLength={tipo.limite} placeholder={tipo.exemplo} required value={dados.chavePix} onChange={e => alterar('chavePix', e.target.value)} onBlur={e => {
            // Não truncar uma chave inválida para fazê-la passar pela validação.
            if (!validarVendedor({ ...dados, chavePix: e.target.value }).erros.chavePix) alterar('chavePix', mascararChavePix(e.target.value, dados.tipoChavePix));
          }} aria-invalid={!!erros.chavePix} aria-describedby="pix-key-help erro-chave" />
          <p id="pix-key-help" className="mt-2 break-words text-xs leading-5 text-muted">Use a chave {tipo.nome.toLowerCase()} cadastrada no seu banco. Exemplo: {tipo.exemplo}.</p>
          <p id="erro-chave" className="mt-1 text-sm text-red-700">{erros.chavePix}</p>
        </div>
      </fieldset>
      <p className="mt-3 text-sm font-bold text-red-700" role="alert">{erro}</p>
      <button className={`${botao} mt-5 w-full`} type="submit" disabled={ocupado}>{ocupado ? 'Aguarde…' : 'Salvar e acessar o painel'}</button>
      {vendedor ? <Link className="mt-4 inline-flex min-h-11 items-center font-bold text-brand underline" to="/vendedor">Cancelar e voltar ao painel</Link> : (
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-sm leading-6 text-muted">Ana Martins. Usuário de demonstração</p>
          <button type="button" className="mt-3 min-h-12 w-full rounded-xl border border-brand px-4 py-3 font-bold text-brand disabled:opacity-50" disabled={ocupado} onClick={demonstracao}>Usar vendedora de demonstração</button>
        </div>
      )}
    </form>
  );
}

export default function CadastroVendedor() {
  const { vendedor, status } = useVendedor();
  return (
    <div className="mx-auto max-w-xl">
      <Link className="mb-5 inline-flex min-h-11 items-center font-bold text-brand" to="/">← Início</Link>
      {status === 'carregando' || status === 'erro' ? <EstadoVendedor /> : <Formulario key={vendedor?.id || 'novo'} vendedor={vendedor} />}
    </div>
  );
}
