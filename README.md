<h1 align="center">Editor de Texto</h1>

<p align="center">Editor rich-text no navegador, com exportação para <b>PDF</b> e <b>Word (.docx)</b>.</p>

<p align="center">
  <img src="docs/prints/editor.png" alt="Tela principal do editor" width="900">
</p>

## Sobre

Projeto feito durante a faculdade: um editor de texto que roda direto no navegador, sem instalar nada.
O texto fica numa "folha" tamanho A4 e é salvo automaticamente no navegador (localStorage).

## Prints

| Tema escuro | Localizar e substituir |
|---|---|
| ![Tema escuro](docs/prints/tema-escuro.png) | ![Localizar e substituir](docs/prints/localizar.png) |

| Menu Arquivo | Inserir tabela |
|---|---|
| ![Menu Arquivo](docs/prints/menu-arquivo.png) | ![Inserir tabela](docs/prints/inserir-tabela.png) |

**Documento exportado para Word (.docx)** — o mesmo texto da tela principal, aberto num editor de texto:

<p align="center">
  <img src="docs/prints/exportado-word.png" alt="Documento exportado em .docx" width="600">
</p>

## Funcionalidades

**Formatação**
- Negrito, itálico, sublinhado, tachado, sobrescrito e subscrito
- Estilos de parágrafo: texto normal, Título 1/2/3, citação e bloco de código
- Fonte e tamanho (em pt), cor do texto e marca-texto
- Alinhamento (esquerda, centro, direita, justificado) e recuo
- Listas com marcadores e numeradas (com subníveis)
- Limpar formatação, desfazer e refazer

**Inserir**
- Links (Ctrl+K), imagens (do computador ou arrastando para a página), tabelas, linha horizontal, data e hora
- Clique duplo numa imagem para mudar a largura; Tab navega entre as células da tabela

**Arquivos**
- Exportar para **PDF** e **Word (.docx)**
- Salvar como HTML (Ctrl+S) ou texto (.txt), imprimir (Ctrl+P)
- Abrir arquivos .html, .txt, .md e .docx

**Outros**
- Localizar e substituir (Ctrl+F)
- Contador de palavras, caracteres e tempo de leitura
- Salvamento automático, tema escuro, tela cheia e zoom

## Como usar

```bash
git clone <url-do-repositorio>
```

Depois é só abrir o `index.html` no navegador (ou usar a extensão *Live Server* do VS Code).

> A exportação para PDF/Word e a abertura de .docx baixam as bibliotecas da internet na primeira vez.
> Sem internet, o botão **Word** salva um `.doc` compatível e o botão **PDF** abre a janela de impressão
> (escolha "Salvar como PDF").

## Estrutura

```
index.html        → interface (barra de ferramentas, folha, modais)
css/estilo.css    → visual, tema escuro e estilos de impressão
js/index.js       → lógica do editor (formatação, busca, arquivos, autosave)
js/exportar.js    → conversão para PDF e .docx e leitura de .docx
docs/prints/      → imagens usadas neste README
```

## Tecnologias

| Tecnologia | Uso |
|---|---|
| HTML, CSS e JavaScript | Base do editor (`contentEditable`) |
| [Bootstrap 5](https://getbootstrap.com) + Bootstrap Icons | Interface e ícones |
| [docx](https://docx.js.org) | Geração do arquivo Word (.docx) |
| [html2pdf.js](https://github.com/eKoopmans/html2pdf.js) | Geração do PDF |
| [mammoth.js](https://github.com/mwilliamson/mammoth.js) | Leitura de arquivos .docx |
