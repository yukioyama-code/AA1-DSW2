// Regras puras compartilhadas pelo formulário React e pela API simulada.
export const tiposChavePix = {
  email: { nome: 'E-mail', exemplo: 'voce@exemplo.com', limite: 77 },
  cpf: { nome: 'CPF', exemplo: '000.000.000-00', limite: 14 },
  cnpj: { nome: 'CNPJ', exemplo: '00.000.000/0000-00', limite: 18 },
  phone: { nome: 'Celular', exemplo: '(11) 99999-9999', limite: 20 },
  random: { nome: 'Chave aleatória', exemplo: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx', limite: 36 },
};

// Mantém as letras e os acentos do nome da cidade.
export function formatarCidade(valor) {
  return valor.normalize('NFC').replace(/[^\p{L}\p{M} '\u2019-]/gu, '').replace(/ +/g, ' ');
}

// Aplica a máscara de acordo com o tipo da chave Pix.
export function mascararChavePix(valor, tipo) {
  if (tipo === 'email') return valor.replace(/\s/g, '').toLowerCase().slice(0, 77);
  let digitos = valor.replace(/\D/g, '');
  let modelo = { cpf: '###.###.###-##', cnpj: '##.###.###/####-##' }[tipo];
  if (tipo === 'phone') {
    if (valor.startsWith('+55') || (digitos.length === 13 && digitos.startsWith('55'))) digitos = digitos.slice(2);
    modelo = '(##) #####-####';
  }
  if (tipo === 'random') {
    digitos = valor.replace(/[^0-9a-f]/gi, '').toLowerCase();
    modelo = '########-####-####-####-############';
  }
  if (!modelo) return valor;
  let resultado = '';
  let indice = 0;
  for (const caractere of modelo) {
    if (indice >= digitos.length) break;
    resultado += caractere === '#' ? digitos[indice++] : caractere;
  }
  return resultado;
}

// Confere o formato e prepara a chave para salvar na API.
export function normalizarChavePix(chave, tipo) {
  const valor = typeof chave === 'string' ? chave.trim() : '';
  if (tipo === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor) && valor.length <= 77) return valor.toLowerCase();
  if (tipo === 'cpf' || tipo === 'cnpj') {
    const digitos = valor.replace(/[.\-\/\s]/g, '');
    if (new RegExp(`^\\d{${tipo === 'cpf' ? 11 : 14}}$`).test(digitos)) return digitos;
  }
  if (tipo === 'phone') {
    let digitos = valor.replace(/[()\-\s+]/g, '');
    if (/^\d{11}$/.test(digitos)) digitos = `55${digitos}`;
    if (/^55\d{11}$/.test(digitos)) return `+${digitos}`;
  }
  if (tipo === 'random' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor)) return valor.toLowerCase();
  throw new Error('Confira o formato da chave Pix e o tipo selecionado.');
}

// Retorna os dados normalizados e os erros de cada campo.
export function validarVendedor(entrada = {}) {
  const dados = {
    nome: typeof entrada?.nome === 'string' ? entrada.nome.normalize('NFC').trim() : '',
    cidade: typeof entrada?.cidade === 'string' ? formatarCidade(entrada.cidade).trim() : '',
    tipoChavePix: entrada?.tipoChavePix,
  };
  const erros = {};
  const textoPix = valor => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/gi, '').trim();
  if (!dados.nome || dados.nome.length > 25 || !textoPix(dados.nome)) erros.nome = 'Informe um nome de até 25 caracteres.';
  if (!dados.cidade || dados.cidade.length > 15 || !textoPix(dados.cidade)) erros.cidade = 'Informe uma cidade de até 15 caracteres.';
  if (typeof dados.tipoChavePix !== 'string' || !Object.hasOwn(tiposChavePix, dados.tipoChavePix)) erros.tipoChavePix = 'Selecione um tipo de chave Pix válido.';
  try {
    dados.chavePix = normalizarChavePix(entrada?.chavePix, dados.tipoChavePix);
  } catch (erro) {
    erros.chavePix = erro.message;
  }
  return { dados, erros };
}

// Estoque zero é indisponível; sem limite definido, usa zero.
export function situacaoEstoque(produto) {
  if (produto.estoque === 0) return 'indisponivel';
  return produto.estoque <= (produto.estoqueMinimo ?? 0) ? 'baixo' : 'disponivel';
}

// Calcula os quatro totais exibidos no painel.
export function indicadoresEstoque(produtos) {
  return {
    produtos: produtos.length,
    unidades: produtos.reduce((total, produto) => total + produto.estoque, 0),
    baixos: produtos.filter(produto => situacaoEstoque(produto) === 'baixo').length,
    indisponiveis: produtos.filter(produto => situacaoEstoque(produto) === 'indisponivel').length,
  };
}

// Mostra pendentes primeiro e os mais recentes de cada situação no início.
export function ordenarAvisos(avisos) {
  return [...avisos].sort((a, b) => Number(a.situacao === 'conferido') - Number(b.situacao === 'conferido') || Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
}
