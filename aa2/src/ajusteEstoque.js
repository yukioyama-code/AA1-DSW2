export function validarAjuste(anterior, novo) {
  if (!Number.isSafeInteger(novo) || novo < 0) return 'Informe uma quantidade inteira a partir de zero.';
  if (novo === anterior) return 'A quantidade informada já está em estoque.';
  return '';
}
