export const limiteImagemProduto = 2 * 1024 * 1024;
export const tiposImagemProduto = ['image/jpeg', 'image/png', 'image/webp'];

export function imagemProdutoValida(imagem) {
  if (typeof imagem !== 'string' || imagem.length > 4 * Math.ceil(limiteImagemProduto / 3) + 32) return false;
  const [cabecalho, base64, ...restante] = imagem.split(',');
  if (restante.length || !tiposImagemProduto.some(tipo => cabecalho === `data:${tipo};base64`)) return false;
  if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return false;
  const padding = base64.endsWith('==') ? 2 : Number(base64.endsWith('='));
  return base64.length * 3 / 4 - padding <= limiteImagemProduto;
}

export function precoEmCentavos(entrada) {
  const preco = entrada.trim();
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(preco)) return NaN;
  const [reais, centavos = ''] = preco.split(/[,.]/);
  return Number(reais + centavos.padEnd(2, '0'));
}

// Regra compartilhada entre o formulário e a API.
export function validarProduto(entrada) {
  const dados = {
    nome: typeof entrada?.nome === 'string' ? entrada.nome.trim() : '',
    descricao: typeof entrada?.descricao === 'string' ? entrada.descricao.trim() : '',
    categoria: typeof entrada?.categoria === 'string' ? entrada.categoria.trim() : '',
    precoCentavos: entrada?.precoCentavos,
    estoque: entrada?.estoque,
    estoqueMinimo: entrada?.estoqueMinimo ?? 0,
    vendedorId: typeof entrada?.vendedorId === 'string' ? entrada.vendedorId.trim() : '',
  };
  const erros = {};

  if (!dados.nome || dados.nome.length > 80) erros.nome = 'Informe um nome de até 80 caracteres.';
  if (dados.descricao.length > 500) erros.descricao = 'A descrição deve ter até 500 caracteres.';
  if (!dados.categoria || dados.categoria.length > 50) erros.categoria = 'Informe uma categoria de até 50 caracteres.';
  if (!Number.isSafeInteger(dados.precoCentavos) || dados.precoCentavos <= 0) {
    erros.precoCentavos = 'Informe um preço maior que zero, com até duas casas decimais.';
  }
  if (!Number.isSafeInteger(dados.estoque) || dados.estoque < 0) {
    erros.estoque = 'Informe um estoque inicial inteiro a partir de zero.';
  }
  if (!Number.isSafeInteger(dados.estoqueMinimo) || dados.estoqueMinimo < 0) {
    erros.estoqueMinimo = 'Informe um estoque mínimo inteiro a partir de zero.';
  }
  if (!dados.vendedorId || dados.vendedorId.length > 200) erros.vendedorId = 'Selecione um vendedor válido.';
  if (entrada?.imagem !== undefined) {
    if (imagemProdutoValida(entrada.imagem)) dados.imagem = entrada.imagem;
    else erros.imagem = 'Escolha uma imagem JPG, PNG ou WebP de até 2 MB.';
  }
  return { dados, erros };
}
