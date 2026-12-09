# Vendinha por Confiança

Projeto acadêmico da disciplina Desenvolvimento de Sistemas Web II. A AA1 contém o protótipo em HTML, CSS e JavaScript. A AA2, na pasta [`aa2/`](aa2/), integra as telas React ao backend simulado.

A aplicação representa uma plataforma para vendinhas autônomas. O comprador consulta um produto, escolhe a quantidade e pode gerar o Pix Copia e Cola e declarar a retirada. O vendedor cadastra produtos e acompanha o estoque e os avisos pelo painel.

## Integrantes

- Carolina Megumi Nogai — 834418
- Yuki Hiroji Oyama — 830916

## Tecnologias da AA2

- **React e React Router** para os componentes e as rotas da aplicação.
- **Vite e Tailwind CSS** para o ambiente de desenvolvimento, a compilação e o layout responsivo, com reaproveitamento do tema da AA1.
- **JavaScript e Node.js** para as regras compartilhadas de validação, o servidor e os testes automatizados com `node:test`.
- **JSON Server** para a API REST simulada. O React consulta e envia dados com `fetch`, e o servidor persiste os registros em `aa2/server/db.json`, criado a partir de `seed.json`.
- **Web Storage API** para lembrar o vendedor selecionado e o filtro de avisos no `localStorage`.

## Telas da AA2

- Página inicial da plataforma
- Página do produto
- Pagamento com Pix Copia e Cola e declaração de retirada
- Cadastro do vendedor
- Painel do vendedor
- Cadastro de produto

## Como executar

Com Node.js 24, execute na raiz do repositório:

```bash
cd aa2
npm ci
npm run dev
```

Em outro terminal, ainda na pasta `aa2`, execute `npm run dev:api`. Abra [a aplicação](http://127.0.0.1:5173/) no navegador. O Vite encaminha as chamadas a `/api` para a porta `3001`. No PowerShell, você pode usar `npm.cmd` no lugar de `npm`.

Na pasta `aa2`, use `npm test` para rodar os testes e `npm run build` para gerar a compilação. Veja o [README da AA2](aa2/README.md) para detalhes das rotas e da API.

Para abrir o protótipo da AA1, use o [`index.html` da raiz](index.html). Na AA2, a retirada é registrada por declaração do comprador, e a conferência do Pix cabe ao vendedor.
