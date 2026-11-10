// A small Markdown renderer for blog posts: headings, paragraphs, bold, italic, links,
// images, lists, quotes, code, rules and simple tables (| a | b | rows, the second row of dashes). All text is escaped first, so a post can never
// carry its own HTML or scripts; links and images must be http(s).
// Works as a page script (window.Markdown) and when imported by Netlify's edge function.
globalThis.Markdown = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => (/^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : /^\/[^\s"'<>]*$/.test(u) ? u : '#');

  // Inline: code, images, links, bold, italic (on already-escaped text)
  function inline(text) {
    const codes = [];
    let s = esc(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => `<img src="${safeUrl(url.replace(/&amp;/g, '&'))}" alt="${alt}" loading="lazy">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      const href = safeUrl(url.replace(/&amp;/g, '&'));
      const ext = /^https?:/i.test(href) && !/stayos/i.test(href);
      return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  }

  function render(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let para = [], list = null, quote = [], code = null, table = [];
    const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
    const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map(i => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
    const flushQuote = () => { if (quote.length) { out.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`); quote = []; } };
    // A table: header row, a row of dashes, then body rows; cells are inline Markdown like any text
    const cells = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    const flushTable = () => {
      if (!table.length) return;
      if (table.length >= 2 && /^[\s|:-]+$/.test(table[1])) {
        const head = cells(table[0]), body = table.slice(2).map(cells);
        out.push(`<div class="md-table"><table><thead><tr>${head.map(c => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((c, i) => (i ? `<td>${inline(c)}</td>` : `<th scope="row">${inline(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`);
      } else table.forEach(r => para.push(r.trim()));
      table = [];
    };
    const flushAll = () => { flushPara(); flushList(); flushQuote(); flushTable(); };
    for (const line of lines) {
      if (code !== null) {
        if (/^```/.test(line)) { out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); code = null; } else code.push(line);
        continue;
      }
      let m;
      if (/^```/.test(line)) { flushAll(); code = []; }
      else if ((m = line.match(/^(#{2,4})\s+(.+)$/))) { flushAll(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); }
      else if (/^#\s+/.test(line)) { flushAll(); out.push(`<h2>${inline(line.replace(/^#\s+/, ''))}</h2>`); }
      else if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flushAll(); out.push('<hr>'); }
      else if (/^\s*\|.*\|\s*$/.test(line)) { flushPara(); flushList(); flushQuote(); table.push(line); }
      else if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); flushList(); quote.push(m[1]); }
      else if ((m = line.match(/^\s*[-*]\s+(.+)$/))) { flushPara(); flushQuote(); if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; } list.items.push(m[1]); }
      else if ((m = line.match(/^\s*\d+[.)]\s+(.+)$/))) { flushPara(); flushQuote(); if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; } list.items.push(m[1]); }
      else if (!line.trim()) flushAll();
      else if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) { flushAll(); out.push(`<figure>${inline(line)}${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ''}</figure>`); }
      else { flushList(); flushQuote(); para.push(line.trim()); }
    }
    if (code !== null) out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    flushAll();
    return out.join('\n');
  }

  // Plain text for descriptions and reading time
  const text = md => String(md || '').replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*_`-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const readingMins = md => Math.max(1, Math.round(text(md).split(' ').length / 220));
  const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

  return { render, text, readingMins, slugify, esc };
})();
