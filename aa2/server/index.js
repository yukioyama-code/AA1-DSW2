import { validarAjuste } from '../src/ajusteEstoque.js';
import { randomUUID } from 'node:crypto';
import { constants, copyFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import jsonServer from 'json-server';
import { validarAvisoEstoque } from '../src/validarAvisoEstoque.js';
import { validarVendedor } from '../src/vendedorRegras.js';
import { validarProduto } from '../src/produtoRegras.js';
import { calcularPagamento } from '../src/pagamentoPix.js';

const seed = fileURLToPath(new URL('./seed.json', import.meta.url));
const database = process.env.VENDINHA_DB_FILE || fileURLToPath(new URL('./db.json', import.meta.url));

try {
  copyFileSync(seed, database, constants.COPYFILE_EXCL);
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}

const server = jsonServer.create();
const router = jsonServer.router(database);
server.disable('jsonp callback');
server.use(jsonServer.bodyParser);
server.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

function salvarEstoque(atualizado, res) {
  // Publica estoque e histórico em uma única troca de arquivo antes de atualizar a memória.
  const temporario = `${database}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporario, JSON.stringify(atualizado, null, 2), { flag: 'wx' });
    renameSync(temporario, database);
  } catch (erro) {
    try {
      rmSync(temporario, { force: true });
    } catch (falhaLimpeza) {
      console.error('Falha ao limpar arquivo temporário do estoque:', falhaLimpeza.message);
    }
    console.error('Falha ao gravar estoque:', erro.message);
    res.status(500).json({ mensagem: 'Não foi possível salvar o estoque. Tente novamente.' });
    return false;
  }
  router.db.setState(atualizado);
  return true;
}

server.get('/api/ajustesEstoque', (req, res) => {
  const ajustes = router.db.getState().ajustesEstoque ?? [];
  res.json(ajustes.filter(item => item.vendedorId === req.query.vendedorId).reverse());
});

server.post('/api/ajustesEstoque', (req, res) => {
  const { produtoId, vendedorId, estoqueAnterior, estoqueNovo } = req.body ?? {};
  const estado = router.db.getState();
  const produto = estado.produtos.find(item => item.id === produtoId);
  if (!produto) return res.status(404).json({ mensagem: 'Produto não encontrado.' });
  if (produto.vendedorId !== vendedorId) return res.status(403).json({ mensagem: 'Produto de outra vendinha.' });
  if (estoqueAnterior !== produto.estoque) {
    return res.status(409).json({ mensagem: 'O estoque mudou. Atualize o painel e confira o saldo antes de ajustar.' });
  }
  const mensagem = validarAjuste(estoqueAnterior, estoqueNovo);
  if (mensagem) return res.status(422).json({ mensagem });

  const ajuste = {
    id: randomUUID(), produtoId, vendedorId, produtoNome: produto.nome,
    estoqueAnterior, estoqueNovo, criadoEm: new Date().toISOString(),
  };
  const atualizado = {
    ...estado,
    produtos: estado.produtos.map(item => item.id === produtoId ? { ...item, estoque: estoqueNovo } : item),
    ajustesEstoque: [...(estado.ajustesEstoque ?? []), ajuste],
  };
  if (!salvarEstoque(atualizado, res)) return;
  return res.status(201).json(ajuste);
});

server.get('/api/vendas', (_req, res) => res.json(router.db.getState().vendas ?? []));

server.post('/api/vendas', (req, res) => {
  const { tentativaId, produtoId, quantidade, precoUnitarioCentavos } = req.body ?? {};
  if (typeof tentativaId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tentativaId)
    || typeof produtoId !== 'string' || !produtoId || !Number.isSafeInteger(quantidade) || quantidade < 1
    || !Number.isSafeInteger(precoUnitarioCentavos) || precoUnitarioCentavos < 1) {
    return res.status(422).json({ mensagem: 'Confira os dados da retirada.' });
  }

  const estado = router.db.getState();
  const vendas = estado.vendas ?? [];
  const existente = vendas.find(venda => venda.id === tentativaId);
  if (existente) {
    if (existente.produtoId !== produtoId || existente.quantidade !== quantidade
      || existente.precoUnitarioCentavos !== precoUnitarioCentavos) {
      return res.status(409).json({ mensagem: 'Esta confirmação já foi usada para outra retirada.' });
    }
    return res.json(existente);
  }

  const produto = estado.produtos.find(item => item.id === produtoId);
  if (!produto) return res.status(404).json({ mensagem: 'Produto não encontrado.' });
  if (produto.precoCentavos !== precoUnitarioCentavos) {
    return res.status(409).json({ mensagem: 'O preço mudou. Volte ao produto e confira o valor antes de confirmar.' });
  }
  let totalCentavos;
  try {
    totalCentavos = calcularPagamento(produto, quantidade);
  } catch (erro) {
    return res.status(409).json({ mensagem: erro.message });
  }
  const vendedor = estado.vendedores.find(item => item.id === produto.vendedorId);
  if (!vendedor || Object.keys(validarVendedor(vendedor).erros).length) {
    return res.status(409).json({ mensagem: 'O vendedor precisa configurar os dados Pix para registrar retiradas.' });
  }

  const estoqueRestante = produto.estoque - quantidade;
  const venda = {
    id: tentativaId, produtoId, produtoNome: produto.nome, vendedorId: produto.vendedorId,
    quantidade, precoUnitarioCentavos: produto.precoCentavos, totalCentavos, estoqueRestante,
    criadoEm: new Date().toISOString(),
  };
  const atualizado = {
    ...estado,
    produtos: estado.produtos.map(item => item.id === produtoId ? { ...item, estoque: estoqueRestante } : item),
    vendas: [...vendas, venda],
  };
  if (!salvarEstoque(atualizado, res)) return;
  return res.status(201).json(venda);
});

server.post('/api/produtos', (req, res) => {
  const { dados, erros } = validarProduto(req.body);
  if (Object.keys(erros).length) return res.status(422).json({ mensagem: 'Confira os dados do produto.', campos: erros });
  if (!router.db.get('vendedores').find({ id: dados.vendedorId }).value()) {
    return res.status(404).json({ mensagem: 'Vendedor não encontrado. Confira o vendedor selecionado no painel.' });
  }
  const produto = { id: randomUUID(), ...dados };
  router.db.get('produtos').push(produto).write();
  return res.status(201).json(produto);
});

// Valida e salva um novo vendedor com identificador próprio.
server.post('/api/vendedores', (req, res) => {
  const { dados, erros } = validarVendedor(req.body);
  if (Object.keys(erros).length) return res.status(422).json({ mensagem: 'Confira os dados do vendedor.', campos: erros });
  const vendedor = { id: randomUUID(), ...dados };
  router.db.get('vendedores').push(vendedor).write();
  return res.status(201).json(vendedor);
});

// Atualiza o cadastro sem mudar o identificador do vendedor.
server.patch('/api/vendedores/:id', (req, res) => {
  const registro = router.db.get('vendedores').find({ id: req.params.id });
  const atual = registro.value();
  if (!atual) return res.status(404).json({ mensagem: 'Vendedor não encontrado.' });
  const { dados, erros } = validarVendedor({ ...atual, ...req.body });
  if (Object.keys(erros).length) return res.status(422).json({ mensagem: 'Confira os dados do vendedor.', campos: erros });
  // Somente os campos normalizados entram no cadastro; id e associações não mudam.
  registro.assign(dados).write();
  return res.json(registro.value());
});

// Confere um aviso do vendedor informado, sem alterar o estoque.
server.post('/api/avisosEstoque/:id/conferencia', (req, res) => {
  const registro = router.db.get('avisosEstoque').find({ id: req.params.id });
  const aviso = registro.value();
  if (!aviso) return res.status(404).json({ mensagem: 'Aviso não encontrado.' });
  if (typeof req.body?.vendedorId !== 'string' || aviso.vendedorId !== req.body.vendedorId) {
    return res.status(403).json({ mensagem: 'Este aviso não pertence ao vendedor selecionado.' });
  }
  // Uma nova tentativa preserva a primeira data de conferência.
  if (aviso.situacao !== 'conferido') registro.assign({ situacao: 'conferido', conferidoEm: new Date().toISOString() }).write();
  return res.json(registro.value());
});

server.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  if (req.method !== 'POST' || req.path !== '/avisosEstoque') {
    return res.status(405).json({ mensagem: 'Operação indisponível.' });
  }

  const { produtoId, estoqueExibido, quantidadeEncontrada, observacao = '' } = req.body ?? {};
  const produto = router.db.get('produtos').find({ id: produtoId }).value();

  if (!produto) {
    return res.status(404).json({ mensagem: 'Produto não encontrado.' });
  }
  if (estoqueExibido !== produto.estoque) {
    return res.status(409).json({ mensagem: 'O estoque mudou. Recarregue a página para consultar a quantidade atual.' });
  }
  const mensagem = validarAvisoEstoque(quantidadeEncontrada, estoqueExibido, observacao);
  if (mensagem) return res.status(422).json({ mensagem });

  req.body = {
    id: randomUUID(),
    produtoId: produto.id,
    produtoNome: produto.nome,
    vendedorId: produto.vendedorId,
    estoqueExibido,
    quantidadeEncontrada,
    observacao: observacao.trim(),
    criadoEm: new Date().toISOString(),
    situacao: 'pendente',
  };
  next();
});

server.use('/api', router);
const listener = server.listen(Number(process.env.VENDINHA_API_PORT || 3001), '127.0.0.1', () => {
  console.log(`API da Vendinha disponível em http://127.0.0.1:${listener.address().port}/api`);
});
