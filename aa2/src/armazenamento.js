export const chaveVendedorAtivo = 'vendinha:aa2:vendedor-ativo:v1';
export const chaveFiltroAvisos = id => `vendinha:aa2:painel:${id}:avisos-filtro:v1`;
export const filtrosAvisos = ['todos', 'pendentes', 'conferidos'];
const aviso = 'O armazenamento do navegador está indisponível. A seleção e as preferências serão mantidas apenas enquanto esta aplicação estiver aberta.';

export function lerPreferencia(chave, padrao, validar) {
  try {
    const valor = localStorage.getItem(chave);
    if (valor === null) return { valor: padrao, aviso: '' };
    if (validar(valor)) return { valor, aviso: '' };
    localStorage.removeItem(chave);
    return { valor: padrao, aviso: 'Uma preferência inválida foi descartada. Selecione novamente.' };
  } catch {
    return { valor: padrao, aviso };
  }
}

export function salvarPreferencia(chave, valor) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
    return '';
  } catch {
    return aviso;
  }
}
