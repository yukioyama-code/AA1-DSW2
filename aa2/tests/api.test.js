import test from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcularPagamento, gerarCodigoPix } from '../src/pagamentoPix.js';

test('API de vendedores, produtos e avisos, com banco temporário isolado', { timeout: 20000 }, async t => {
  // Usa um banco temporário para não alterar os dados da aplicação.
  const diretorio = await mkdtemp(join(tmpdir(), 'vendinha-api-test-'));
  const database = join(diretorio, 'db.json');
  const baseAntiga = JSON.parse(await readFile(new URL('../server/seed.json', import.meta.url), 'utf8'));
  delete baseAntiga.vendas;
  await writeFile(database, JSON.stringify(baseAntiga));
  const processo = spawn(process.execPath, [fileURLToPath(new URL('../server/index.js', import.meta.url))], {
    env: { ...process.env, VENDINHA_DB_FILE: database, VENDINHA_API_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    if (processo.exitCode === null) {
      const encerrado = once(processo, 'exit');
      processo.kill();
      await encerrado;
    }
    await rm(diretorio, { recursive: true, force: true });
  });
  let logs = '';
  const base = await new Promise((resolve, reject) => {
    const limite = setTimeout(() => reject(new Error(`A API não iniciou: ${logs}`)), 10000);
    processo.on('error', erro => { clearTimeout(limite); reject(erro); });
    processo.on('exit', () => { clearTimeout(limite); reject(new Error(`A API encerrou: ${logs}`)); });
    processo.stderr.on('data', trecho => { logs += trecho; });
    processo.stdout.on('data', trecho => {
      logs += trecho;
      const endereco = logs.match(/http:\/\/127\.0\.0\.1:\d+\/api/);
      if (endereco) { clearTimeout(limite); resolve(endereco[0]); }
    });
  });
  async function requisitar(caminho, method = 'GET', body) {
    const resposta = await fetch(`${base}${caminho}`, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    return { status: resposta.status, dados: await resposta.json() };
  }
  const cadastro = { nome: 'Carolina', cidade: 'São Carlos', tipoChavePix: 'email', chavePix: 'CAROL@EXEMPLO.COM' };
  let vendedor;
  let aviso;
  const produtoOriginal = (await requisitar('/produtos/cafe-coado')).dados;

  await t.test('cria e edita vendedor, preserva id e não altera Ana ou o café', async () => {
    const criado = await requisitar('/vendedores', 'POST', { ...cadastro, id: 'ana-martins', intruso: true });
    assert.equal(criado.status, 201);
    vendedor = criado.dados;
    assert.notEqual(vendedor.id, 'ana-martins');
    assert.equal(vendedor.chavePix, 'carol@exemplo.com');
    assert.equal(vendedor.intruso, undefined);
    const editado = await requisitar(`/vendedores/${vendedor.id}`, 'PATCH', { nome: 'Carolina Nogai', id: 'outra', intruso: true });
    assert.equal(editado.status, 200);
    assert.equal(editado.dados.id, vendedor.id);
    assert.equal(editado.dados.nome, 'Carolina Nogai');
    assert.equal(editado.dados.intruso, undefined);
    assert.equal((await requisitar('/vendedores/ana-martins')).dados.nome, 'Ana Martins');
    assert.deepEqual((await requisitar('/produtos/cafe-coado')).dados, produtoOriginal);
    assert.deepEqual((await requisitar(`/produtos?vendedorId=${vendedor.id}`)).dados, []);
    const persistido = JSON.parse(await readFile(database, 'utf8'));
    assert.equal(persistido.vendedores.find(item => item.id === vendedor.id).nome, 'Carolina Nogai');
  });

  await t.test('rejeita cadastro inválido, edição inválida e vendedor inexistente', async () => {
    assert.equal((await requisitar('/vendedores', 'POST', {})).status, 422);
    for (const tipo of ['email', 'cpf', 'cnpj', 'phone', 'random']) {
      assert.equal((await requisitar('/vendedores', 'POST', { ...cadastro, tipoChavePix: tipo, chavePix: 'invalida' })).status, 422);
    }
    assert.equal((await requisitar(`/vendedores/${vendedor.id}`, 'PATCH', { nome: '' })).status, 422);
    assert.equal((await requisitar('/vendedores/inexistente', 'PATCH', cadastro)).status, 404);
  });

  await t.test('mantém criação de avisos da página pública e filtros por vendedor', async () => {
    const criado = await requisitar('/avisosEstoque', 'POST', { produtoId: 'cafe-coado', estoqueExibido: 12, quantidadeEncontrada: 8, observacao: ' Conferir a prateleira. ' });
    assert.equal(criado.status, 201);
    aviso = criado.dados;
    assert.equal(aviso.situacao, 'pendente');
    assert.equal(aviso.observacao, 'Conferir a prateleira.');
    assert.equal((await requisitar('/avisosEstoque?vendedorId=ana-martins')).dados.length, 1);
    assert.deepEqual((await requisitar(`/avisosEstoque?vendedorId=${vendedor.id}`)).dados, []);
    assert.equal((await requisitar('/avisosEstoque', 'POST', { produtoId: 'cafe-coado', estoqueExibido: 11, quantidadeEncontrada: 8 })).status, 409);
    assert.equal((await requisitar('/avisosEstoque', 'POST', { produtoId: 'cafe-coado', estoqueExibido: 12, quantidadeEncontrada: 12 })).status, 422);
  });

  await t.test('conferência verifica associação, é idempotente e preserva estoque e histórico', async () => {
    const caminho = `/avisosEstoque/${aviso.id}/conferencia`;
    assert.equal((await requisitar(caminho, 'POST', { vendedorId: vendedor.id })).status, 403);
    const conferido = await requisitar(caminho, 'POST', { vendedorId: 'ana-martins' });
    assert.equal(conferido.status, 200);
    assert.equal(conferido.dados.situacao, 'conferido');
    assert.ok(Number.isFinite(Date.parse(conferido.dados.conferidoEm)));
    for (const chave of Object.keys(aviso).filter(chave => chave !== 'situacao')) assert.deepEqual(conferido.dados[chave], aviso[chave]);
    assert.deepEqual((await requisitar(caminho, 'POST', { vendedorId: 'ana-martins' })).dados, conferido.dados);
    assert.deepEqual((await requisitar('/produtos/cafe-coado')).dados, produtoOriginal);
    assert.equal((await requisitar('/avisosEstoque/inexistente/conferencia', 'POST', { vendedorId: 'ana-martins' })).status, 404);
    const persistido = JSON.parse(await readFile(database, 'utf8'));
    assert.equal(persistido.avisosEstoque[0].conferidoEm, conferido.dados.conferidoEm);
  });

  const novoProduto = { vendedorId: vendedor.id, nome: ' Cookie ', categoria: 'Doces', precoCentavos: 350, estoque: 5 };

  await t.test('cadastra produto, lista no painel e usa os dados no pagamento', async () => {
    const imagem = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO/aL6sAAAAASUVORK5CYII=';
    const criado = await requisitar('/produtos', 'POST', { ...novoProduto, imagem, id: 'cafe-coado' });
    assert.equal(criado.status, 201);
    const produto = criado.dados;
    assert.notEqual(produto.id, 'cafe-coado');
    assert.equal(produto.nome, 'Cookie');
    assert.equal(produto.estoqueMinimo, 0);
    assert.equal(produto.imagem, imagem);
    assert.deepEqual((await requisitar(`/produtos?vendedorId=${vendedor.id}`)).dados, [produto]);
    assert.deepEqual((await requisitar(`/produtos/${produto.id}`)).dados, produto);
    const total = calcularPagamento(produto, 2);
    assert.equal(total, 700);
    assert.match(gerarCodigoPix(vendedor, total), /54047\.00/);
    const persistido = JSON.parse(await readFile(database, 'utf8'));
    assert.deepEqual(persistido.produtos.find(item => item.id === produto.id), produto);
    assert.deepEqual((await requisitar('/produtos/cafe-coado')).dados, produtoOriginal);
  });

  await t.test('rejeita preço ou estoque inválido e vendedor inexistente', async () => {
    for (const campos of [{ precoCentavos: -100 }, { precoCentavos: '350' }, { estoque: 1.5 }, { estoqueMinimo: -1 }]) {
      assert.equal((await requisitar('/produtos', 'POST', { ...novoProduto, ...campos })).status, 422);
    }
    assert.equal((await requisitar('/produtos', 'POST', { ...novoProduto, imagem: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 422);
    assert.equal((await requisitar('/produtos', 'POST', { ...novoProduto, vendedorId: 'inexistente' })).status, 404);
    assert.equal((await requisitar(`/produtos?vendedorId=${vendedor.id}`)).dados.length, 1);
  });

  await t.test('registra retirada uma vez e rejeita preço antigo ou estoque insuficiente', async () => {
    const [produto] = (await requisitar(`/produtos?vendedorId=${vendedor.id}`)).dados;
    const venda = { tentativaId: randomUUID(), produtoId: produto.id, quantidade: 3, precoUnitarioCentavos: 350 };
    assert.deepEqual((await requisitar('/vendas')).dados, []);
    assert.equal((await requisitar('/vendas', 'POST', { ...venda, quantidade: 0 })).status, 422);
    assert.equal((await requisitar('/vendas', 'POST', { ...venda, precoUnitarioCentavos: 300 })).status, 409);

    const concorrente = { ...venda, tentativaId: randomUUID() };
    const respostas = await Promise.all([venda, concorrente].map(dados => requisitar('/vendas', 'POST', dados)));
    assert.deepEqual(respostas.map(item => item.status).sort(), [201, 409]);
    const registrada = respostas.find(item => item.status === 201).dados;
    assert.equal(registrada.totalCentavos, 1050);
    assert.equal(registrada.estoqueRestante, 2);
    assert.equal(registrada.vendedorId, vendedor.id);
    const repetida = await requisitar('/vendas', 'POST', { ...venda, tentativaId: registrada.id });
    assert.deepEqual(repetida, { status: 200, dados: registrada });
    assert.equal((await requisitar('/vendas', 'POST', { ...venda, tentativaId: registrada.id, quantidade: 1 })).status, 409);
    assert.deepEqual((await requisitar('/vendas')).dados, [registrada]);
    assert.equal((await requisitar(`/produtos/${produto.id}`)).dados.estoque, 2);
    const persistido = JSON.parse(await readFile(database, 'utf8'));
    assert.deepEqual(persistido.vendas, [registrada]);
    assert.equal(persistido.produtos.find(item => item.id === produto.id).estoque, 2);
  });

  await t.test('ajusta estoque e preserva histórico por vendedor', async () => {
    const { id: produtoId, vendedorId, estoque } = produtoOriginal;
    const ajustar = campos => requisitar('/ajustesEstoque', 'POST', {
      produtoId, vendedorId, estoqueAnterior: estoque, estoqueNovo: estoque + 2, ...campos,
    });
    assert.equal((await ajustar({ vendedorId: vendedor.id })).status, 403);
    for (const campos of [{ estoqueNovo: -1 }, { estoqueNovo: 1.5 }, { estoqueNovo: estoque },
      { estoqueNovo: null }, { estoqueNovo: '3' }]) {
      assert.equal((await ajustar(campos)).status, 422);
    }
    const tentativas = await Promise.all([ajustar(), ajustar()]);
    assert.deepEqual(tentativas.map(r => r.status).sort(), [201, 409]);
    assert.equal((await ajustar({ estoqueAnterior: estoque + 2, estoqueNovo: 0 })).status, 201);
    assert.equal((await ajustar({ estoqueAnterior: 0, estoqueNovo: 3 })).status, 201);
    const historico = (await requisitar(`/ajustesEstoque?vendedorId=${vendedorId}`)).dados;
    assert.deepEqual(historico.map(a => a.estoqueNovo), [3, 0, estoque + 2]);
    assert.deepEqual((await requisitar(`/ajustesEstoque?vendedorId=${vendedor.id}`)).dados, []);
    const banco = JSON.parse(await readFile(database, 'utf8'));
    assert.deepEqual(banco.ajustesEstoque, historico.reverse());
    assert.equal(banco.produtos.find(p => p.id === produtoId).estoque, 3);
  });

  await t.test('demais mutações permanecem bloqueadas', async () => {
    assert.equal((await requisitar('/produtos/cafe-coado', 'PATCH', { estoque: 100 })).status, 405);
    assert.equal((await requisitar(`/avisosEstoque/${aviso.id}`, 'PATCH', { situacao: 'conferido' })).status, 405);
    assert.equal((await requisitar(`/vendedores/${vendedor.id}`, 'DELETE')).status, 405);
  });
});
