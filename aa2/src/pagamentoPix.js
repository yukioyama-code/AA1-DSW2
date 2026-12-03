import { validarVendedor } from './vendedorRegras.js';

const encoder = new TextEncoder();

function campoPix(id, valor) {
  const tamanho = encoder.encode(valor).length;
  if (tamanho > 99) throw new Error('Campo Pix muito longo.');
  return id + String(tamanho).padStart(2, '0') + valor;
}

// Calcula o código de verificação do Pix.
function checksumPix(payload) {
  let crc = 0xffff;
  for (const byte of encoder.encode(payload)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function textoPix(valor) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
}

export function calcularPagamento(produto, quantidade) {
  if (!Number.isSafeInteger(quantidade) || quantidade < 1) {
    throw new Error('Volte ao produto e selecione uma quantidade válida.');
  }
  if (!Number.isSafeInteger(produto?.estoque) || quantidade > produto.estoque) {
    throw new Error('A quantidade selecionada excede o estoque disponível. Volte ao produto para ajustar.');
  }
  const totalCentavos = produto.precoCentavos * quantidade;
  if (!Number.isSafeInteger(produto.precoCentavos) || !Number.isSafeInteger(totalCentavos) || totalCentavos <= 0) {
    throw new Error('O preço deste produto está indisponível.');
  }
  return totalCentavos;
}

// Monta o Pix Copia e Cola com o valor e o recebedor.
export function gerarCodigoPix(vendedor, totalCentavos) {
  const { dados, erros } = validarVendedor(vendedor);
  if (Object.keys(erros).length) {
    throw new Error('O vendedor ainda precisa configurar os dados Pix no painel.');
  }
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos <= 0) {
    throw new Error('Valor do Pix inválido.');
  }
  const valor = `${Math.floor(totalCentavos / 100)}.${String(totalCentavos % 100).padStart(2, '0')}`;
  if (valor.length > 13) throw new Error('O valor excede o limite do campo Pix.');

  const payload = campoPix('00', '01')
    + campoPix('26', campoPix('00', 'br.gov.bcb.pix') + campoPix('01', dados.chavePix))
    + campoPix('52', '0000') + campoPix('53', '986')
    + campoPix('54', valor) + campoPix('58', 'BR')
    + campoPix('59', textoPix(dados.nome)) + campoPix('60', textoPix(dados.cidade))
    + campoPix('62', campoPix('05', '***')) + '6304';
  return payload + checksumPix(payload);
}
