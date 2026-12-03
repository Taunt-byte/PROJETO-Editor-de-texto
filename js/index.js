/* ================================================================
   Editor de texto — lógica principal
   Usa contentEditable + document.execCommand (suportado por todos os
   navegadores atuais) para a formatação rich-text.
   ================================================================ */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const editor = $('#editor');
  const titleInput = $('#docTitle');
  const STORAGE_KEY = 'editor-de-texto:documento';
  const THEME_KEY = 'editor-de-texto:tema';

  // ---------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------
  const toastEl = $('#toast');
  const toast = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 3000 });
  function avisar(msg, tipo = 'info') {
    toastEl.className = `toast align-items-center border-0 ${tipo}`;
    $('#toastMsg').textContent = msg;
    toast.show();
  }
  window.avisar = avisar; // usado pelo exportar.js

  function nomeArquivo(ext) {
    const base = (titleInput.value || 'documento').trim()
      .replace(/[\\/:*?"<>|#&']+/g, '').replace(/\s+/g, ' ') || 'documento';
    return `${base}.${ext}`;
  }

  function baixar(blob, nome) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  window.baixar = baixar;

  function escapeHtml(s) {
    return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  /** Remove scripts/atributos perigosos de HTML vindo de arquivos abertos. */
  function sanitizar(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, iframe, object, embed, link, meta').forEach((n) => n.remove());
    doc.body.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((a) => {
        if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    return doc.body.innerHTML;
  }

  /** HTML do editor sem as marcações temporárias da busca. */
  function htmlLimpo() {
    const clone = editor.cloneNode(true);
    clone.querySelectorAll('mark.find-hit').forEach((m) => m.replaceWith(...m.childNodes));
    clone.querySelectorAll('img.selected').forEach((i) => i.classList.remove('selected'));
    return clone.innerHTML;
  }
  window.htmlLimpo = htmlLimpo;

  // ---------------------------------------------------------------
  // Seleção: guardamos o último intervalo selecionado no editor,
  // porque clicar em selects/inputs da barra tira o foco dele.
  // ---------------------------------------------------------------
  let ultimaSelecao = null;
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (sel.rangeCount && editor.contains(sel.anchorNode)) {
      ultimaSelecao = sel.getRangeAt(0).cloneRange();
      atualizarBarra();
    }
  });
  function restaurarSelecao() {
    editor.focus();
    if (ultimaSelecao) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(ultimaSelecao);
    }
  }

  function exec(cmd, valor = null) {
    restaurarSelecao();
    document.execCommand('styleWithCSS', false, true);
    document.execCommand(cmd, false, valor);
    aoAlterar();
  }

  // ---------------------------------------------------------------
  // Barra de ferramentas
  // ---------------------------------------------------------------
  document.querySelectorAll('[data-cmd]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // mantém a seleção
    btn.addEventListener('click', () => exec(btn.dataset.cmd));
  });

  $('#blockFormat').addEventListener('change', (e) => exec('formatBlock', `<${e.target.value}>`));
  $('#fontName').addEventListener('change', (e) => exec('fontName', e.target.value));
  $('#fontSize').addEventListener('change', (e) => aplicarTamanho(e.target.value));

  /** execCommand só aceita tamanhos 1–7; aplicamos 7 e trocamos pelo valor em pt. */
  function aplicarTamanho(pt) {
    restaurarSelecao();
    document.execCommand('styleWithCSS', false, false);
    document.execCommand('fontSize', false, '7');
    editor.querySelectorAll('font[size="7"]').forEach((f) => {
      const span = document.createElement('span');
      span.style.fontSize = `${pt}pt`;
      span.append(...f.childNodes);
      f.replaceWith(span);
    });
    aoAlterar();
  }

  // cores
  function ligarCor(inputId, barId, cmd) {
    const input = $(inputId);
    input.addEventListener('input', () => { $(barId).style.background = input.value; });
    input.addEventListener('change', () => exec(cmd, input.value));
  }
  ligarCor('#foreColor', '#foreBar', 'foreColor');
  ligarCor('#backColor', '#backBar', 'hiliteColor');

  const estados = ['bold', 'italic', 'underline', 'strikeThrough', 'superscript', 'subscript',
    'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'insertUnorderedList', 'insertOrderedList'];

  function atualizarBarra() {
    estados.forEach((cmd) => {
      const btn = document.querySelector(`[data-cmd="${cmd}"]`);
      try { btn?.classList.toggle('active', document.queryCommandState(cmd)); } catch { /* ignora */ }
    });
    try {
      const bloco = (document.queryCommandValue('formatBlock') || 'p').toLowerCase();
      const sel = $('#blockFormat');
      sel.value = [...sel.options].some((o) => o.value === bloco) ? bloco : 'p';
    } catch { /* ignora */ }
    // fonte e tamanho do ponto onde está o cursor
    const no = window.getSelection().anchorNode;
    const el = no && (no.nodeType === 1 ? no : no.parentElement);
    if (el && editor.contains(el)) {
      const cs = getComputedStyle(el);
      const fonte = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const optF = [...$('#fontName').options].find((o) => o.value.toLowerCase() === fonte.toLowerCase());
      if (optF) $('#fontName').value = optF.value;
      const pt = Math.round(parseFloat(cs.fontSize) * 0.75);
      const optS = [...$('#fontSize').options].find((o) => +o.value === pt);
      if (optS) $('#fontSize').value = optS.value;
    }
  }

  // ---------------------------------------------------------------
  // Ações (botões com data-action)
  // ---------------------------------------------------------------
  const acoes = {
    novo() {
      if (editor.textContent.trim() && !confirm('Começar um documento novo? O texto atual será apagado.')) return;
      editor.innerHTML = '<p><br></p>';
      titleInput.value = 'Documento sem título';
      aoAlterar(); editor.focus();
    },
    abrir: () => $('#fileOpen').click(),
    salvarHtml() {
      const html = `<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(titleInput.value)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.5;max-width:800px;margin:2rem auto;}
table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}img{max-width:100%}
blockquote{border-left:4px solid #adb5bd;margin-left:1.5em;padding-left:1em}pre{background:#f1f3f5;padding:.75em}</style>
</head><body>\n${htmlLimpo()}\n</body></html>`;
      baixar(new Blob([html], { type: 'text/html' }), nomeArquivo('html'));
      avisar('Arquivo HTML salvo.', 'ok');
    },
    salvarTxt() {
      baixar(new Blob([editor.innerText], { type: 'text/plain;charset=utf-8' }), nomeArquivo('txt'));
      avisar('Arquivo de texto salvo.', 'ok');
    },
    imprimir: () => window.print(),
    exportPdf: () => Exportar.pdf(editor, nomeArquivo('pdf')),
    exportDocx: () => Exportar.docx(editor, nomeArquivo('docx'), titleInput.value),
    tema() {
      const html = document.documentElement;
      const novo = html.dataset.bsTheme === 'dark' ? 'light' : 'dark';
      html.dataset.bsTheme = novo;
      localStorage.setItem(THEME_KEY, novo);
    },
    telaCheia() {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    },
    limparFormatacao() {
      exec('removeFormat');
      exec('formatBlock', '<p>');
    },
    link() {
      const sel = ultimaSelecao ? ultimaSelecao.toString() : '';
      $('#linkText').value = sel;
      $('#linkUrl').value = '';
      modalLink.show();
      setTimeout(() => $('#linkUrl').focus(), 300);
    },
    imagem: () => $('#fileImage').click(),
    tabela: () => modalTabela.show(),
    dataHora() {
      const agora = new Date().toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' });
      exec('insertText', agora);
    },
    localizar: () => abrirBusca(),
  };
  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => { if (btn.classList.contains('tb-btn')) e.preventDefault(); });
    btn.addEventListener('click', () => acoes[btn.dataset.action]?.());
  });

  // ---------------------------------------------------------------
  // Link
  // ---------------------------------------------------------------
  const modalLink = new bootstrap.Modal('#modalLink');
  $('#btnInserirLink').addEventListener('click', () => {
    let url = $('#linkUrl').value.trim();
    if (!url) return;
    if (!/^(https?:|mailto:|#)/i.test(url)) url = `https://${url}`;
    const texto = $('#linkText').value.trim() || url;
    modalLink.hide();
    const temSelecao = ultimaSelecao && !ultimaSelecao.collapsed && ultimaSelecao.toString() === texto;
    if (temSelecao) exec('createLink', url);
    else exec('insertHTML', `<a href="${escapeHtml(url)}" target="_blank">${escapeHtml(texto)}</a>&nbsp;`);
  });
  $('#linkUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnInserirLink').click(); });

  // Ctrl+clique abre o link
  editor.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, '_blank', 'noopener');
  });

  // ---------------------------------------------------------------
  // Imagem
  // ---------------------------------------------------------------
  $('#fileImage').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => exec('insertHTML', `<img src="${reader.result}" alt="${escapeHtml(file.name)}" style="width:50%">`);
    reader.readAsDataURL(file);
  });

  // Clique seleciona a imagem; duplo clique muda a largura
  editor.addEventListener('click', (e) => {
    editor.querySelectorAll('img.selected').forEach((i) => i.classList.remove('selected'));
    if (e.target.tagName === 'IMG') e.target.classList.add('selected');
  });
  editor.addEventListener('dblclick', (e) => {
    if (e.target.tagName !== 'IMG') return;
    const atual = parseInt(e.target.style.width, 10) || 100;
    const v = prompt('Largura da imagem (% da página):', atual);
    if (v && !isNaN(v)) {
      e.target.style.width = `${Math.min(100, Math.max(5, +v))}%`;
      e.target.style.height = 'auto';
      aoAlterar();
    }
  });

  // ---------------------------------------------------------------
  // Tabela
  // ---------------------------------------------------------------
  const modalTabela = new bootstrap.Modal('#modalTabela');
  $('#btnInserirTabela').addEventListener('click', () => {
    const linhas = Math.min(50, Math.max(1, +$('#tblRows').value || 1));
    const colunas = Math.min(12, Math.max(1, +$('#tblCols').value || 1));
    const cab = $('#tblHeader').checked;
    let html = '<table><tbody>';
    for (let r = 0; r < linhas; r++) {
      html += '<tr>';
      for (let c = 0; c < colunas; c++) html += (cab && r === 0) ? '<th><br></th>' : '<td><br></td>';
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    modalTabela.hide();
    exec('insertHTML', html);
  });

  // Tab dentro da tabela pula para a próxima célula (cria linha no fim)
  editor.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const cel = window.getSelection().anchorNode?.parentElement?.closest('td,th') ||
      (window.getSelection().anchorNode?.nodeType === 1 && window.getSelection().anchorNode.closest?.('td,th'));
    e.preventDefault();
    if (!cel) { document.execCommand('insertText', false, '    '); return; }
    const celulas = [...cel.closest('table').querySelectorAll('td,th')];
    let i = celulas.indexOf(cel) + (e.shiftKey ? -1 : 1);
    if (i >= celulas.length) {
      const tr = cel.closest('tr').cloneNode(true);
      tr.querySelectorAll('td,th').forEach((c) => { const td = document.createElement('td'); td.innerHTML = '<br>'; c.replaceWith(td); });
      cel.closest('tbody, table').appendChild(tr);
      celulas.push(...tr.children);
    }
    i = Math.max(0, i);
    const destino = celulas[i];
    const r = document.createRange();
    r.selectNodeContents(destino); r.collapse(false);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  });

  // ---------------------------------------------------------------
  // Abrir arquivos
  // ---------------------------------------------------------------
  function markdownParaHtml(md) {
    const inline = (s) => escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\*(.+?)\*/g, '<i>$1</i>')
      .replace(/`(.+?)`/g, '<code>$1</code>')
      .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
    let html = ''; let lista = null;
    const fechaLista = () => { if (lista) { html += `</${lista}>`; lista = null; } };
    md.split(/\r?\n/).forEach((linha) => {
      let m;
      if ((m = linha.match(/^(#{1,3})\s+(.*)/))) { fechaLista(); html += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
      else if ((m = linha.match(/^\s*[-*]\s+(.*)/))) { if (lista !== 'ul') { fechaLista(); html += '<ul>'; lista = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = linha.match(/^\s*\d+\.\s+(.*)/))) { if (lista !== 'ol') { fechaLista(); html += '<ol>'; lista = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = linha.match(/^>\s?(.*)/))) { fechaLista(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
      else if (linha.trim() === '') { fechaLista(); }
      else { fechaLista(); html += `<p>${inline(linha)}</p>`; }
    });
    fechaLista();
    return html;
  }

  $('#fileOpen').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    try {
      let html;
      if (ext === 'docx') html = await Exportar.importarDocx(file);
      else {
        const texto = await file.text();
        if (ext === 'html' || ext === 'htm') html = sanitizar(texto);
        else if (ext === 'md') html = markdownParaHtml(texto);
        else html = texto.split(/\r?\n/).map((l) => `<p>${escapeHtml(l) || '<br>'}</p>`).join('');
      }
      editor.innerHTML = html || '<p><br></p>';
      titleInput.value = file.name.replace(/\.[^.]+$/, '');
      aoAlterar();
      avisar(`"${file.name}" aberto.`, 'ok');
    } catch (err) {
      console.error(err);
      avisar(`Não foi possível abrir o arquivo: ${err.message}`, 'erro');
    }
  });

  // arrastar e soltar arquivo na página
  editor.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (/\.(docx|html?|txt|md)$/i.test(file.name)) {
      e.preventDefault();
      const dt = new DataTransfer(); dt.items.add(file);
      $('#fileOpen').files = dt.files;
      $('#fileOpen').dispatchEvent(new Event('change'));
    } else if (file.type.startsWith('image/')) {
      e.preventDefault();
      const dt = new DataTransfer(); dt.items.add(file);
      $('#fileImage').files = dt.files;
      $('#fileImage').dispatchEvent(new Event('change'));
    }
  });

  // ---------------------------------------------------------------
  // Localizar e substituir
  // ---------------------------------------------------------------
  let hits = []; let atual = -1;

  function limparDestaques() {
    editor.querySelectorAll('mark.find-hit').forEach((m) => {
      const pai = m.parentNode; m.replaceWith(...m.childNodes); pai.normalize();
    });
    hits = []; atual = -1;
    $('#findCount').textContent = '';
  }

  function buscar() {
    limparDestaques();
    const termo = $('#findText').value;
    if (!termo) return;
    const diferenciar = $('#findCase').checked;
    const alvo = diferenciar ? termo : termo.toLowerCase();
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const nos = [];
    while (walker.nextNode()) nos.push(walker.currentNode);
    nos.forEach((no) => {
      let texto = diferenciar ? no.data : no.data.toLowerCase();
      let idx = texto.indexOf(alvo);
      let resto = no;
      while (idx !== -1) {
        const depois = resto.splitText(idx);
        const fim = depois.splitText(termo.length);
        const mark = document.createElement('mark');
        mark.className = 'find-hit';
        depois.replaceWith(mark); mark.appendChild(depois);
        hits.push(mark);
        resto = fim;
        texto = diferenciar ? resto.data : resto.data.toLowerCase();
        idx = texto.indexOf(alvo);
      }
    });
    $('#findCount').textContent = hits.length ? `${hits.length} resultado(s)` : 'Nenhum resultado';
    if (hits.length) irPara(0);
  }

  function irPara(i) {
    if (!hits.length) return;
    hits[atual]?.classList.remove('current');
    atual = (i + hits.length) % hits.length;
    hits[atual].classList.add('current');
    hits[atual].scrollIntoView({ block: 'center', behavior: 'smooth' });
    $('#findCount').textContent = `${atual + 1} de ${hits.length}`;
  }

  function abrirBusca() {
    $('#findPanel').classList.remove('d-none');
    const sel = window.getSelection().toString();
    if (sel && sel.length < 80) $('#findText').value = sel;
    $('#findText').focus(); $('#findText').select();
    buscar();
  }
  function fecharBusca() {
    limparDestaques();
    $('#findPanel').classList.add('d-none');
    editor.focus();
  }

  let buscaTimer;
  $('#findText').addEventListener('input', () => { clearTimeout(buscaTimer); buscaTimer = setTimeout(buscar, 200); });
  $('#findCase').addEventListener('change', buscar);
  $('#findText').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); irPara(atual + (e.shiftKey ? -1 : 1)); }
    if (e.key === 'Escape') fecharBusca();
  });
  $('#findNext').addEventListener('click', () => irPara(atual + 1));
  $('#findPrev').addEventListener('click', () => irPara(atual - 1));
  $('#findClose').addEventListener('click', fecharBusca);
  $('#replaceOne').addEventListener('click', () => {
    if (atual < 0) return;
    const m = hits[atual];
    m.replaceWith(document.createTextNode($('#replaceText').value));
    aoAlterar(); buscar();
  });
  $('#replaceAll').addEventListener('click', () => {
    const n = hits.length;
    hits.forEach((m) => m.replaceWith(document.createTextNode($('#replaceText').value)));
    hits = []; editor.normalize();
    aoAlterar(); buscar();
    avisar(`${n} ocorrência(s) substituída(s).`, 'ok');
  });

  // ---------------------------------------------------------------
  // Atalhos de teclado
  // ---------------------------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); acoes.salvarHtml(); }
    else if (k === 'f') { e.preventDefault(); abrirBusca(); }
    else if (k === 'k') { e.preventDefault(); acoes.link(); }
    else if (k === 'p') { e.preventDefault(); acoes.imprimir(); }
  });

  // ---------------------------------------------------------------
  // Estatísticas, salvamento automático e zoom
  // ---------------------------------------------------------------
  function atualizarStats() {
    const texto = editor.innerText.replace(/ /g, ' ');
    const palavras = (texto.match(/\S+/g) || []).length;
    const chars = texto.replace(/\n/g, '').length;
    const minutos = Math.max(1, Math.round(palavras / 200));
    $('#stats').textContent = `${palavras} palavra${palavras === 1 ? '' : 's'} · ${chars} caracteres · ~${minutos} min de leitura`;
  }

  let saveTimer;
  function aoAlterar() {
    atualizarStats();
    $('#saveStatus').innerHTML = '<i class="bi bi-arrow-repeat"></i> Salvando…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ titulo: titleInput.value, html: htmlLimpo(), em: Date.now() }));
        $('#saveStatus').innerHTML = '<i class="bi bi-cloud-check"></i> Salvo no navegador';
      } catch {
        $('#saveStatus').innerHTML = '<i class="bi bi-exclamation-triangle text-warning"></i> Não salvo (documento grande demais)';
      }
    }, 600);
  }
  editor.addEventListener('input', aoAlterar);
  titleInput.addEventListener('input', aoAlterar);

  $('#zoom').addEventListener('input', (e) => {
    document.documentElement.style.setProperty('--zoom', e.target.value / 100);
    $('#zoomLabel').textContent = `${e.target.value}%`;
  });

  // ---------------------------------------------------------------
  // Inicialização
  // ---------------------------------------------------------------
  const temaSalvo = localStorage.getItem(THEME_KEY);
  if (temaSalvo) document.documentElement.dataset.bsTheme = temaSalvo;

  document.execCommand('defaultParagraphSeparator', false, 'p');

  const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if (salvo?.html) {
    editor.innerHTML = salvo.html;
    titleInput.value = salvo.titulo || titleInput.value;
  } else {
    editor.innerHTML = `
      <h1>Bem-vindo ao Editor de Texto</h1>
      <p>Este editor tem formatação <b>rich-text</b>: <i>itálico</i>, <u>sublinhado</u>,
      <span style="color:#d63384">cores</span>, <span style="background-color:#ffe066">marca-texto</span>,
      listas, tabelas, imagens e links.</p>
      <ul><li>Use a barra acima para formatar o texto.</li><li>Clique em <b>PDF</b> ou <b>Word</b> para baixar o documento.</li></ul>
      <p>O texto é salvo automaticamente no navegador. Apague isto e comece a escrever!</p>`;
  }
  atualizarStats();
  editor.focus();
})();
