// Centraliza as requisições à API e as mensagens de erro.
export async function consultarApi(caminho, opcoes = {}) {
  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, {
      ...opcoes,
      headers: { ...(opcoes.body ? { 'Content-Type': 'application/json' } : {}), ...opcoes.headers },
    });
  } catch (erro) {
    if (erro.name === 'AbortError') throw erro;
    throw new Error('Não foi possível conectar à API. Verifique se o servidor está iniciado e tente novamente.');
  }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const erro = new Error(dados?.mensagem || 'Não foi possível concluir a operação. Tente novamente.');
    erro.status = resposta.status;
    erro.campos = dados?.campos;
    throw erro;
  }
  return dados;
}
