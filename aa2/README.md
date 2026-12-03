# Vendinha por Confiança · AA2

Base da aplicação em React, com Vite, React Router e o tema Tailwind da AA1.

## Executar localmente

Com Node.js 24 de referência, execute a partir da pasta `AA1-DSW2`:

```bash
cd aa2
npm ci
npm run dev
```

Em outro terminal, também a partir de `aa2`, inicie a API:

```bash
npm run dev:api
```

Abra o endereço exibido pelo Vite. O navegador usa esse mesmo endereço para as chamadas a `/api`. O Vite encaminha essas chamadas ao JSON Server, que roda localmente na porta 3001. Para gerar o build, execute `npm run build`.

| Rota | Tela |
| --- | --- |
| `/` | Início |
| `/produto/cafe-coado` | Café coado, com dados carregados da API |
| `/pagamento/cafe-coado?quantidade=2` | Resumo do pagamento e Pix Copia e Cola |
| `/vendedor` | Painel do vendedor |
| `/cadastro-vendedor` | Cadastro ou edição do vendedor selecionado |
| `/cadastro-produto` | Cadastro de produto da vendinha selecionada |

O JSON Server carrega `server/seed.json` na primeira execução e grava os avisos em `server/db.json`. Para voltar aos dados iniciais, pare a API e remova o arquivo local `server/db.json`. O próximo início recria o arquivo a partir da carga inicial.

A página do produto consulta `GET /api/produtos/:id` e `GET /api/vendedores/:id`. O formulário envia `produtoId`, `estoqueExibido`, `quantidadeEncontrada` e `observacao` para `POST /api/avisosEstoque`. O servidor valida a quantidade e a observação, verifica se o estoque exibido ainda é atual e registra o aviso como pendente.

## Cadastro e painel do vendedor

Para testar o pagamento, selecione a **vendedora de demonstração** e complete o cadastro da Ana em **Editar cadastro** com uma cidade e uma chave Pix fictícia, como `ana@example.com`. Abra o Café coado pelo painel, selecione duas unidades e clique em **Ver pagamento via Pix**. A tela mostra R$ 6,00 e permite copiar o código. Em **Já realizei o pagamento**, o comprador declara o pagamento e registra a retirada. O estoque é ajustado pelo vendedor no painel. A chave fictícia serve para demonstrar o fluxo local.

Ao abrir `/vendedor` sem uma seleção ativa, a aplicação encaminha para `/cadastro-vendedor`. Cadastre nome, cidade, tipo de chave Pix e chave Pix para criar um vendedor com identificador próprio.

No painel, use **Cadastrar produto**, preencha nome, categoria, preço e estoque inicial. Descrição, estoque mínimo e imagem (JPG, PNG ou WebP de até 2 MB) são opcionais. A etiqueta ao lado é uma prévia ilustrativa. Ao salvar, o painel lista o novo produto com o link para a página pública. Com estoque positivo e os dados Pix do vendedor completos, selecione uma quantidade na página do produto e avance para o pagamento.

Para demonstrar os dados existentes, use **Usar vendedora de demonstração**. Essa ação seleciona `ana-martins`, que já possui o Café coado. Seu cadastro inicial contém apenas nome e identificador: o painel avisa que é necessário completar os dados Pix em **Editar cadastro**. Se Ana não existir na base, a aplicação informa o problema, sem recriá-la automaticamente.

O painel consulta produtos e avisos do vendedor selecionado e calcula produtos cadastrados, unidades em estoque, produtos com estoque baixo e produtos indisponíveis. Estoque zero é indisponível; estoque positivo até `estoqueMinimo` é baixo. Produtos antigos sem esse limite usam zero como padrão. Não são exibidos totais fictícios de vendas.

Os avisos pendentes aparecem primeiro, com os mais recentes no início de cada situação. É possível filtrar todos, pendentes ou conferidos. **Marcar como conferido** preserva o histórico e registra a data de conferência, sem alterar o estoque. **Atualizar painel** busca os dados novamente, inclusive avisos enviados pela página pública em outra aba. Não há atualização periódica automática.

**Trocar vendedor** remove apenas a seleção local e retorna ao cadastro; nenhum registro é excluído. Não há autenticação: selecionar um identificador não comprova a identidade de um vendedor. A associação dos avisos é verificada pelo servidor, mas isso não substitui autenticação e autorização em uma aplicação real.

### API simulada

| Operação | Corpo / comportamento |
| --- | --- |
| `POST /api/vendedores` | `{ nome, cidade, tipoChavePix, chavePix }`; retorna o cadastro normalizado com `id` gerado pelo servidor e status 201. |
| `POST /api/produtos` | `{ vendedorId, nome, categoria, descricao, precoCentavos, estoque, estoqueMinimo, imagem }`; a imagem opcional é uma URL de dados. Valida os dados, vincula a um vendedor existente e retorna o produto com status 201. |
| `POST /api/vendas` | `{ tentativaId, produtoId, quantidade, precoUnitarioCentavos }`; confere preço e estoque atuais, calcula o total e grava a retirada com status 201. Repetir a mesma confirmação retorna o registro existente com status 200. |
| `GET /api/vendas` | Lista as retiradas declaradas. |
| `PATCH /api/produtos/:id/estoque` | `{ vendedorId, estoqueAnterior, estoque }`; atualiza a quantidade informada pelo vendedor. Se outro ajuste já alterou a quantidade, retorna 409. |
| `PATCH /api/vendedores/:id` | Atualiza os campos cadastrais enviados, valida o cadastro resultante e preserva o identificador. |
| `GET /api/produtos?vendedorId=:id` | Lista os produtos do vendedor. |
| `GET /api/avisosEstoque?vendedorId=:id` | Lista os avisos do vendedor. |
| `POST /api/avisosEstoque/:id/conferencia` | `{ vendedorId }`; retorna o aviso com `situacao: "conferido"` e `conferidoEm` em ISO. Repetições preservam a primeira data. |

O cadastro aceita `email`, `cpf`, `cnpj`, `phone` e `random` como tipos de chave. Nome e cidade têm limites de 25 e 15 caracteres. Formulário e servidor compartilham as regras de normalização e validação de formato; não há consulta bancária, validação de titularidade ou cálculo de dígitos verificadores de CPF/CNPJ. Erros cadastrais retornam 422 com `mensagem` e `campos`; registros ausentes retornam 404 e conferência de aviso de outro vendedor retorna 403. As demais mutações continuam bloqueadas com 405.

### Uso de Web Storage

Cadastros, produtos e avisos ficam exclusivamente na API (`server/db.json`). O `localStorage` armazena somente:

| Chave | Valor |
| --- | --- |
| `vendinha:aa2:vendedor-ativo:v1` | Identificador do vendedor selecionado. |
| `vendinha:aa2:painel:<id>:avisos-filtro:v1` | `todos`, `pendentes` ou `conferidos`; padrão `todos`. |

Valores inválidos são descartados. Se o navegador bloquear o armazenamento, a aplicação mantém a seleção e o filtro em memória e informa que eles não persistirão após recarregar. Um vendedor removido da API tem sua seleção limpa; falha de rede oferece nova tentativa sem apagar a seleção. Não se usa `sessionStorage`, e rascunhos com dados Pix não são persistidos no navegador. Os dados antigos da versão HTML não são importados automaticamente.

## Verificações

```bash
npm test
npm run build
```

Os testes de regras cobrem os tipos de chave Pix, normalização, indicadores, ordenação e armazenamento indisponível. Os testes HTTP iniciam a API em uma porta temporária e utilizam um banco isolado no diretório temporário do sistema, sem tocar em `server/db.json`. Precisam de permissão para abrir uma porta local.

Para conferir manualmente:

1. Cadastre um vendedor, recarregue o painel, edite seus dados e confira que o identificador permanece o mesmo.
2. Troque para Ana, abra o café pelo painel e envie uma diferença de estoque. Volte ao painel, atualize e confira o aviso; o estoque deve permanecer igual.
3. Selecione o filtro de conferidos e recarregue para verificar sua persistência. Teste também um cadastro novo, sem produtos nem avisos.
4. Pare a API e confira mensagens de erro, conservação do formulário e nova tentativa. Bloqueie o armazenamento para testar o uso em memória.
5. Inspecione cadastro e painel em 320, 375, 768, 1024 e 1440 px, incluindo navegação por teclado e textos longos. O painel passa de uma para duas e quatro colunas de indicadores e dispõe produtos e avisos lado a lado no desktop.

Antes de integrar a branch à `main`, incorpore as atualizações da equipe e repita as verificações, com atenção às rotas React e às operações permitidas no servidor. Não versione `server/db.json`, `node_modules` ou `dist`.
