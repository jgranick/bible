/**
 * The small part of Markdown the issue files use, as HTML: headings, paragraphs, lists,
 * tables, code, emphasis and links. Everything is escaped first, so a file cannot add markup.
 */
export function renderMarkdown(text: string): string {
  const lines = text.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  let i = 0;
  const paragraph: string[] = [];
  const flush = (): void => {
    if (paragraph.length) out.push(`<p>${inline(paragraph.join(' '))}</p>`);
    paragraph.length = 0;
  };
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (line.startsWith('```')) {
      flush();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) code.push(lines[i++] ?? '');
      out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);
    } else if (/^#{1,6} /.test(line)) {
      flush();
      const level = Math.min(line.indexOf(' '), 6);
      out.push(`<h${level}>${inline(line.slice(line.indexOf(' ') + 1))}</h${level}>`);
    } else if (/^\|.*\|\s*$/.test(line)) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i] ?? '')) {
        rows.push((lines[i++] ?? '').trim().slice(1, -1).split('|').map((c) => c.trim()));
      }
      i -= 1;
      const body = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
      const head = body.shift() ?? [];
      out.push(
        '<div class="table"><table><thead><tr>' +
          head.map((c) => `<th>${inline(c)}</th>`).join('') +
          '</tr></thead><tbody>' +
          body.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') +
          '</tbody></table></div>',
      );
    } else if (/^\s*[-*] /.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && (/^\s*[-*] /.test(lines[i] ?? '') || /^\s{2,}\S/.test(lines[i] ?? ''))) {
        const item = lines[i++] ?? '';
        if (/^\s*[-*] /.test(item)) items.push(item.replace(/^\s*[-*] /, ''));
        else items[items.length - 1] += ' ' + item.trim();
      }
      i -= 1;
      out.push('<ul>' + items.map((item) => `<li>${inline(item)}</li>`).join('') + '</ul>');
    } else if (line.trim() === '') {
      flush();
    } else {
      paragraph.push(line.trim());
    }
    i += 1;
  }
  flush();
  return out.join('\n');
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inline(text: string): string {
  return escape(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, url: string) =>
      /^https?:/.test(url)
        ? `<a href="${url}" target="_blank" rel="noopener">${label}</a>`
        : `<a href="#" data-issue="${url.split('/').pop() ?? ''}">${label}</a>`,
    )
    // A bare address, after the links above so that theirs are not wrapped twice.
    .replace(/(^|\s)(https?:\/\/[^\s<)]+[^\s<).,])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
