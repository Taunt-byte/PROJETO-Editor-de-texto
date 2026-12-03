/* ================================================================
   Exportar / importar: PDF, Word (.docx) e leitura de .docx
   As bibliotecas são carregadas só quando o usuário clica no botão,
   assim o editor abre rápido e funciona mesmo sem internet.
   ================================================================ */
const Exportar = (() => {
  'use strict';

  const LIBS = {
    docx: 'https://cdn.jsdelivr.net/npm/docx@9.8.1/dist/index.iife.js',
    pdf: 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
    mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js',
  };
  const carregadas = {};

  function carregarScript(url) {
    if (!carregadas[url]) {
      carregadas[url] = new Promise((ok, falha) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = ok;
        s.onerror = () => { delete carregadas[url]; falha(new Error('sem conexão com a internet para baixar a biblioteca')); };
        document.head.appendChild(s);
      });
    }
    return carregadas[url];
  }

  // =============================================================
  // PDF
  // =============================================================
  async function pdf(editor, nome) {
    avisar('Gerando PDF…', 'info');
    try {
      await carregarScript(LIBS.pdf);
    } catch {
      avisar('Sem internet: use "Salvar como PDF" na janela de impressão.', 'erro');
      window.print();
      return;
    }
    const folha = document.createElement('div');
    folha.className = 'page pdf-export';
    folha.innerHTML = htmlLimpo();
    await html2pdf().set({
      margin: [15, 15, 15, 15],
      filename: nome,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', 'img', 'h1', 'h2', 'h3', 'li'] },
    }).from(folha).save();
    avisar('PDF baixado!', 'ok');
  }

  // =============================================================
  // WORD (.docx) — converte o HTML do editor para objetos da lib "docx"
  // =============================================================
  const BLOCOS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
    'blockquote', 'pre', 'table', 'hr', 'section', 'article', 'header', 'footer']);
  const LARGURA_UTIL_TWIPS = 11906 - 2 * 1134; // A4 menos margens de 2 cm
  const LARGURA_UTIL_PX = Math.floor(LARGURA_UTIL_TWIPS / 15);
  const TAMANHOS_FONT = [0, 8, 10, 12, 14, 18, 24, 36]; // <font size=1..7>
  const TAMANHOS_PALAVRA = { 'xx-small': 7, 'x-small': 8, small: 10, medium: 12, large: 14, 'x-large': 18, 'xx-large': 24, 'xxx-large': 36 };

  // --- cores: qualquer formato CSS -> "RRGGBB" ---
  const ctxCor = document.createElement('canvas').getContext('2d');
  function corHex(c) {
    if (!c || /^(transparent|inherit|initial|currentcolor)$/i.test(c)) return null;
    ctxCor.fillStyle = '#000001';
    ctxCor.fillStyle = c;
    const v = ctxCor.fillStyle;
    if (v === '#000001' && !/^#?000001$/i.test(c)) return null; // cor inválida
    if (v.startsWith('#')) return v.slice(1).toUpperCase();
    const m = v.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a] = m[1].split(',').map((x) => parseFloat(x));
    if (a === 0) return null;
    return [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function tamanhoPt(valor) {
    if (!valor) return null;
    if (TAMANHOS_PALAVRA[valor]) return TAMANHOS_PALAVRA[valor];
    const n = parseFloat(valor);
    if (isNaN(n)) return null;
    if (valor.endsWith('pt')) return n;
    if (valor.endsWith('px')) return n * 0.75;
    if (valor.endsWith('em') || valor.endsWith('rem')) return n * 12;
    return null;
  }

  /** Acumula o estilo de texto herdado de um elemento. */
  function estiloDe(el, base) {
    const e = { ...base };
    const tag = el.tagName.toLowerCase();
    if (tag === 'b' || tag === 'strong') e.bold = true;
    if (tag === 'i' || tag === 'em') e.italics = true;
    if (tag === 'u' || tag === 'ins') e.underline = true;
    if (tag === 's' || tag === 'strike' || tag === 'del') e.strike = true;
    if (tag === 'sup') e.sup = true;
    if (tag === 'sub') e.sub = true;
    if (tag === 'code' || tag === 'kbd') e.font = 'Courier New';
    if (tag === 'font') {
      if (el.color) e.color = corHex(el.color) || e.color;
      if (el.face) e.font = el.face.split(',')[0].replace(/["']/g, '').trim();
      if (el.size) e.pt = TAMANHOS_FONT[+el.size] || e.pt;
    }
    const st = el.style;
    if (st.fontWeight) e.bold = st.fontWeight === 'bold' || st.fontWeight === 'bolder' || +st.fontWeight >= 600;
    if (st.fontStyle) e.italics = st.fontStyle === 'italic' || st.fontStyle === 'oblique';
    const deco = `${st.textDecoration} ${st.textDecorationLine}`;
    if (deco.includes('underline')) e.underline = true;
    if (deco.includes('line-through')) e.strike = true;
    if (st.color) e.color = corHex(st.color) || e.color;
    if (st.backgroundColor) e.bg = corHex(st.backgroundColor) || e.bg;
    if (st.fontFamily) e.font = st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    if (st.fontSize) e.pt = tamanhoPt(st.fontSize) || e.pt;
    if (st.verticalAlign === 'super') e.sup = true;
    if (st.verticalAlign === 'sub') e.sub = true;
    return e;
  }

  function propsTexto(D, e) {
    const p = {};
    if (e.bold) p.bold = true;
    if (e.italics) p.italics = true;
    if (e.underline) p.underline = { type: D.UnderlineType.SINGLE };
    if (e.strike) p.strike = true;
    if (e.sup) p.superScript = true;
    if (e.sub) p.subScript = true;
    if (e.color) p.color = e.color;
    if (e.bg) p.shading = { type: D.ShadingType.CLEAR, fill: e.bg, color: 'auto' };
    if (e.font) p.font = e.font;
    if (e.pt) p.size = Math.round(e.pt * 2); // docx usa meio-pontos
    return p;
  }

  // --- imagens ---
  function base64ParaBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function imagemParaRun(D, img) {
    try {
      let bytes; let tipo;
      const m = img.src.match(/^data:image\/(png|jpe?g|gif|bmp);base64,(.*)$/i);
      if (m) {
        tipo = m[1].toLowerCase().replace('jpeg', 'jpg');
        bytes = base64ParaBytes(m[2]);
      } else {
        // outros formatos (webp, svg, URL externa): redesenha em PNG
        await img.decode().catch(() => {});
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        bytes = base64ParaBytes(c.toDataURL('image/png').split(',')[1]);
        tipo = 'png';
      }
      let w = img.offsetWidth || img.naturalWidth || 300;
      let h = img.offsetHeight || img.naturalHeight || 200;
      if (w > LARGURA_UTIL_PX) { h = Math.round(h * LARGURA_UTIL_PX / w); w = LARGURA_UTIL_PX; }
      return new D.ImageRun({ type: tipo, data: bytes, transformation: { width: w, height: h } });
    } catch (err) {
      console.warn('Imagem ignorada no .docx:', err);
      return null;
    }
  }

  /** Converte nós "inline" (texto, spans, links, imagens) em runs. */
  async function runs(D, nos, estilo) {
    const out = [];
    for (const n of nos) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (estilo.pre) {
          n.data.split('\n').forEach((linha, i) => {
            out.push(new D.TextRun({ text: linha, break: i > 0 ? 1 : 0, ...propsTexto(D, estilo) }));
          });
        } else {
          const t = n.data.replace(/\s+/g, ' ');
          if (t) out.push(new D.TextRun({ text: t, ...propsTexto(D, estilo) }));
        }
        continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') {
        // o <br> final que o navegador coloca em parágrafos vazios não vira linha extra
        if (n.nextSibling) out.push(new D.TextRun({ text: '', break: 1 }));
      } else if (tag === 'img') {
        const r = await imagemParaRun(D, n);
        if (r) out.push(r);
      } else if (tag === 'a' && n.getAttribute('href')) {
        const e = { ...estiloDe(n, estilo), underline: true, color: estilo.color || '0563C1' };
        const filhos = await runs(D, n.childNodes, e);
        out.push(new D.ExternalHyperlink({ link: n.href, children: filhos.length ? filhos : [new D.TextRun(n.href)] }));
      } else {
        out.push(...await runs(D, n.childNodes, estiloDe(n, estilo)));
      }
    }
    return out;
  }

  function alinhamento(D, el, atual) {
    const a = (el.style?.textAlign || el.getAttribute?.('align') || '').toLowerCase();
    return ({ left: D.AlignmentType.LEFT, start: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER,
      right: D.AlignmentType.RIGHT, end: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED })[a] ?? atual;
  }

  function recuoPx(el) {
    const v = el.style?.marginLeft || el.style?.paddingLeft || '';
    return v.endsWith('px') ? parseFloat(v) : v.endsWith('pt') ? parseFloat(v) / 0.75 : v.endsWith('em') ? parseFloat(v) * 16 : 0;
  }

  /** Cria um Paragraph com as opções do contexto de bloco. */
  async function paragrafo(D, nos, ctx) {
    const filhos = await runs(D, nos, ctx.texto);
    const op = { children: filhos };
    if (ctx.heading) op.heading = ctx.heading;
    if (ctx.align) op.alignment = ctx.align;
    if (ctx.recuo) op.indent = { left: ctx.recuo };
    if (ctx.lista) {
      if (ctx.lista.tipo === 'ul') op.bullet = { level: ctx.lista.nivel };
      else op.numbering = { reference: 'numerada', level: ctx.lista.nivel, instance: ctx.lista.instancia };
    }
    if (ctx.citacao) op.border = { left: { style: D.BorderStyle.SINGLE, size: 18, color: 'ADB5BD', space: 8 } };
    if (ctx.texto.pre) op.shading = { type: D.ShadingType.CLEAR, fill: 'F1F3F5', color: 'auto' };
    return new D.Paragraph(op);
  }

  /** Percorre uma lista de nós misturando blocos e conteúdo inline. */
  async function blocos(D, nos, ctx, estado) {
    const out = [];
    let inline = [];
    const descarregar = async () => {
      if (inline.length) { out.push(await paragrafo(D, inline, ctx)); inline = []; }
    };
    for (const n of nos) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (n.data.trim() || inline.length) inline.push(n);
      } else if (n.nodeType === Node.ELEMENT_NODE) {
        if (BLOCOS.has(n.tagName.toLowerCase())) {
          await descarregar();
          out.push(...await bloco(D, n, ctx, estado));
        } else {
          inline.push(n);
        }
      }
    }
    await descarregar();
    return out;
  }

  async function bloco(D, el, ctxPai, estado) {
    const tag = el.tagName.toLowerCase();
    const ctx = {
      ...ctxPai,
      align: alinhamento(D, el, ctxPai.align),
      recuo: (ctxPai.recuo || 0) + Math.round(recuoPx(el) * 15),
      texto: estiloDe(el, ctxPai.texto),
    };

    if (/^h[1-6]$/.test(tag)) {
      ctx.heading = D.HeadingLevel[`HEADING_${tag[1]}`];
      ctx.texto = { ...ctx.texto }; // negrito vem do estilo do título
    }

    switch (tag) {
      case 'hr':
        return [new D.Paragraph({ children: [], border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } } })];

      case 'pre':
        ctx.texto = { ...ctx.texto, pre: true, font: 'Courier New', pt: ctx.texto.pt || 10 };
        return [await paragrafo(D, el.childNodes, ctx)];

      case 'blockquote': {
        // o "Aumentar recuo" do navegador também cria <blockquote>, mas sem borda
        const soRecuo = (el.getAttribute('style') || '').includes('border: none');
        ctx.recuo = (ctxPai.recuo || 0) + 720;
        ctx.citacao = !soRecuo;
        if (!soRecuo) ctx.texto = { ...ctx.texto, color: ctx.texto.color || '555555' };
        break;
      }

      case 'ul':
      case 'ol': {
        const nivel = ctxPai.lista ? Math.min(ctxPai.lista.nivel + 1, 8) : 0;
        const lista = { tipo: tag, nivel, instancia: tag === 'ol' ? ++estado.listas : 0 };
        const out = [];
        for (const filho of el.children) {
          const t = filho.tagName.toLowerCase();
          if (t === 'li') {
            out.push(...await blocos(D, filho.childNodes, { ...ctx, recuo: ctxPai.recuo, lista,
              align: alinhamento(D, filho, ctx.align), texto: estiloDe(filho, ctx.texto) }, estado));
          } else {
            out.push(...await bloco(D, filho, { ...ctx, lista }, estado)); // lista aninhada direto no <ul>
          }
        }
        return out;
      }

      case 'table':
        return [await tabela(D, el, ctxPai, estado)];

      default:
        break;
    }

    const res = await blocos(D, el.childNodes, ctx, estado);
    return res.length ? res : [await paragrafo(D, [], ctx)]; // parágrafo vazio = linha em branco
  }

  async function tabela(D, el, ctxPai, estado) {
    const linhas = [...el.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr')];
    const colunas = Math.max(1, ...linhas.map((tr) => [...tr.cells].reduce((s, c) => s + (c.colSpan || 1), 0)));
    const largura = Math.floor(LARGURA_UTIL_TWIPS / colunas);
    const base = { texto: ctxPai.texto };
    const rows = [];
    for (const tr of linhas) {
      const cells = [];
      for (const cel of tr.cells) {
        const th = cel.tagName === 'TH';
        const ctx = { ...base, align: alinhamento(D, cel, undefined), texto: estiloDe(cel, { ...base.texto, bold: th || base.texto.bold }) };
        let conteudo = await blocos(D, cel.childNodes, ctx, estado);
        if (!conteudo.length) conteudo = [new D.Paragraph('')];
        const bg = corHex(cel.style.backgroundColor) || (th ? 'E9ECEF' : null);
        cells.push(new D.TableCell({
          children: conteudo,
          columnSpan: cel.colSpan > 1 ? cel.colSpan : undefined,
          rowSpan: cel.rowSpan > 1 ? cel.rowSpan : undefined,
          shading: bg ? { type: D.ShadingType.CLEAR, fill: bg, color: 'auto' } : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
        }));
      }
      if (cells.length) rows.push(new D.TableRow({ children: cells, tableHeader: tr.cells[0]?.tagName === 'TH' }));
    }
    return new D.Table({
      rows,
      width: { size: LARGURA_UTIL_TWIPS, type: D.WidthType.DXA },
      columnWidths: Array(colunas).fill(largura),
    });
  }

  async function docx(editor, nome, titulo) {
    avisar('Gerando documento Word…', 'info');
    try {
      await carregarScript(LIBS.docx);
    } catch {
      return docLegado(nome);
    }
    const D = window.docx;
    const origem = document.createElement('div');
    origem.className = 'page';
    origem.style.cssText = 'position:absolute;left:-10000px;top:0;transform:none';
    origem.innerHTML = htmlLimpo();
    document.body.appendChild(origem); // precisa estar na página para medir as imagens
    try {
      const filhos = await blocos(D, origem.childNodes, { texto: {} }, { listas: 0 });
      const niveis = [D.LevelFormat.DECIMAL, D.LevelFormat.LOWER_LETTER, D.LevelFormat.LOWER_ROMAN];
      const titulo1 = { run: { size: 48, bold: true, color: '000000', font: 'Calibri' }, paragraph: { spacing: { before: 240, after: 120 } } };
      const doc = new D.Document({
        creator: 'Editor de texto',
        title: titulo,
        styles: {
          default: {
            document: { run: { font: 'Calibri', size: 24 }, paragraph: { spacing: { after: 120, line: 300 } } },
            heading1: titulo1,
            heading2: { ...titulo1, run: { ...titulo1.run, size: 36 } },
            heading3: { ...titulo1, run: { ...titulo1.run, size: 28 } },
          },
        },
        numbering: {
          config: [{
            reference: 'numerada',
            levels: Array.from({ length: 9 }, (_, n) => ({
              level: n,
              format: niveis[n % 3],
              text: `%${n + 1}.`,
              alignment: D.AlignmentType.START,
              style: { paragraph: { indent: { left: 720 * (n + 1), hanging: 360 } } },
            })),
          }],
        },
        sections: [{
          properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
          children: filhos.length ? filhos : [new D.Paragraph('')],
        }],
      });
      const blob = await D.Packer.toBlob(doc);
      baixar(blob, nome);
      avisar('Documento Word (.docx) baixado!', 'ok');
    } finally {
      origem.remove();
    }
  }

  /** Plano B sem internet: .doc em HTML, que o Word também abre. */
  function docLegado(nome) {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><style>body{font-family:Calibri;font-size:12pt}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px}</style></head>
<body>${htmlLimpo()}</body></html>`;
    baixar(new Blob(['﻿', html], { type: 'application/msword' }), nome.replace(/\.docx$/, '.doc'));
    avisar('Sem internet: salvei como .doc (compatível com o Word).', 'info');
  }

  // =============================================================
  // Abrir .docx (usa a biblioteca mammoth)
  // =============================================================
  async function importarDocx(file) {
    await carregarScript(LIBS.mammoth);
    const r = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return r.value;
  }

  return { pdf, docx, importarDocx };
})();
