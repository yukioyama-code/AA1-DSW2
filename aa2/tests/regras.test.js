import test from 'node:test';
import assert from 'node:assert/strict';
import { formatarCidade, indicadoresEstoque, mascararChavePix, normalizarChavePix, ordenarAvisos, situacaoEstoque, validarVendedor } from '../src/vendedorRegras.js';
import { chaveVendedorAtivo, lerPreferencia, salvarPreferencia } from '../src/armazenamento.js';

// Dados fictícios usados para testar a validação e a normalização.
const cadastro = { nome: ' Ana Martins ', cidade: 'São Carlos', tipoChavePix: 'email', chavePix: ' ANA@EXEMPLO.COM ' };

test('cadastro normaliza espaços, acentos e chave, sem aceitar campos desconhecidos', () => {
  const { dados, erros } = validarVendedor({ ...cadastro, id: 'nao-usar', extra: true });
  assert.deepEqual(erros, {});
  assert.deepEqual(dados, { nome: 'Ana Martins', cidade: 'São Carlos', tipoChavePix: 'email', chavePix: 'ana@exemplo.com' });
  assert.equal(formatarCidade('Sa\u0303o  Carlos123'), 'São Carlos');
});

test('cadastro rejeita ausência, excesso de tamanho e dados sem nome utilizável no Pix', () => {
  for (const entrada of [null, {}, { ...cadastro, nome: 'A'.repeat(26) }, { ...cadastro, cidade: 'A'.repeat(16) }, { ...cadastro, nome: '---' }, { ...cadastro, tipoChavePix: 'outro' }]) {
    assert.ok(Object.keys(validarVendedor(entrada).erros).length);
  }
});

test('cinco tipos Pix mantêm o comportamento de formato do protótipo', () => {
  for (const [tipo, entrada, esperado] of [
    ['email', 'ANA@EXEMPLO.COM', 'ana@exemplo.com'],
    ['cpf', '123.456.789-01', '12345678901'],
    ['cnpj', '12.345.678/0001-99', '12345678000199'],
    ['phone', '(11) 99999-9999', '+5511999999999'],
    ['random', 'ABCDEF12-1234-ABCD-1234-ABCDEF123456', 'abcdef12-1234-abcd-1234-abcdef123456'],
  ]) {
    assert.equal(normalizarChavePix(entrada, tipo), esperado);
    const mascarada = mascararChavePix(esperado, tipo);
    assert.equal(normalizarChavePix(mascarada, tipo), esperado);
    assert.throws(() => normalizarChavePix('invalida', tipo));
  }
  assert.equal(normalizarChavePix('+55 (11) 99999-9999', 'phone'), '+5511999999999');
  assert.throws(() => normalizarChavePix('123456789012', 'cpf'));
});

test('indicadores distinguem estoque zero, baixo, limite ausente e lista vazia', () => {
  const produtos = [{ estoque: 0, estoqueMinimo: 5 }, { estoque: 3, estoqueMinimo: 3 }, { estoque: 12 }];
  assert.deepEqual(produtos.map(situacaoEstoque), ['indisponivel', 'baixo', 'disponivel']);
  assert.deepEqual(indicadoresEstoque(produtos), { produtos: 3, unidades: 15, baixos: 1, indisponiveis: 1 });
  assert.deepEqual(indicadoresEstoque([]), { produtos: 0, unidades: 0, baixos: 0, indisponiveis: 0 });
});

test('avisos pendentes vêm primeiro e mais recentes primeiro, sem alterar a lista original', () => {
  const avisos = [
    { id: 'conferido', situacao: 'conferido', criadoEm: '2026-11-29T12:00:00Z' },
    { id: 'antigo', situacao: 'pendente', criadoEm: '2026-11-28T12:00:00Z' },
    { id: 'novo', situacao: 'pendente', criadoEm: '2026-11-29T12:00:00Z' },
  ];
  assert.deepEqual(ordenarAvisos(avisos).map(aviso => aviso.id), ['novo', 'antigo', 'conferido']);
  assert.equal(avisos[0].id, 'conferido');
});

test('storage persiste somente a seleção e descarta valores inválidos', t => {
  const anterior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const valores = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: chave => valores.get(chave) ?? null,
    setItem: (chave, valor) => valores.set(chave, valor),
    removeItem: chave => valores.delete(chave),
  } });
  t.after(() => anterior ? Object.defineProperty(globalThis, 'localStorage', anterior) : delete globalThis.localStorage);
  assert.equal(salvarPreferencia(chaveVendedorAtivo, 'ana-martins'), '');
  assert.deepEqual(lerPreferencia(chaveVendedorAtivo, null, valor => valor === 'ana-martins'), { valor: 'ana-martins', aviso: '' });
  assert.equal(salvarPreferencia(chaveVendedorAtivo, null), '');
  assert.equal(valores.size, 0);
  valores.set(chaveVendedorAtivo, '');
  assert.ok(lerPreferencia(chaveVendedorAtivo, null, Boolean).aviso);
  assert.equal(valores.size, 0);
});

test('storage bloqueado retorna aviso sem impedir o uso em memória', t => {
  const anterior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Bloqueado'); } });
  t.after(() => anterior ? Object.defineProperty(globalThis, 'localStorage', anterior) : delete globalThis.localStorage);
  assert.equal(lerPreferencia(chaveVendedorAtivo, null, Boolean).valor, null);
  assert.ok(lerPreferencia(chaveVendedorAtivo, null, Boolean).aviso);
  assert.ok(salvarPreferencia(chaveVendedorAtivo, 'ana-martins'));
});
