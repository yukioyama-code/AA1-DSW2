const imagens = import.meta.glob('../../imgs/*', { eager: true, query: '?url', import: 'default' });

export function imagemProduto(arquivo) {
  return imagens[`../../imgs/${arquivo}`];
}
