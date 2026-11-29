import { imagemProdutoValida } from './produtoRegras.js';

const imagens = import.meta.glob('../../imgs/*', { eager: true, query: '?url', import: 'default' });

export function imagemProduto(arquivo) {
  return imagens[`../../imgs/${arquivo}`] ?? (imagemProdutoValida(arquivo) ? arquivo : undefined);
}
