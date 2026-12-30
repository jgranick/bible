import { describe, expect, it } from 'vitest';

import { renderMarkdown } from './markdown.ts';

describe('renderMarkdown', () => {
  it('renders the parts the issue files use', () => {
    const html = renderMarkdown('# Title\n\nA *word* and `code`.\n\n- one\n- two\n  more\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<em>word</em>');
    expect(html).toContain('<code>code</code>');
    expect(html).toContain('<li>two more</li>');
    expect(html).toContain('<th>a</th>');
    expect(html).toContain('<td>2</td>');
  });

  it('escapes markup and keeps links to other issues inside the app', () => {
    const html = renderMarkdown('<script>x</script> [see](0005-punish-judge-age.md) [out](https://example.org)');
    expect(html).not.toContain('<script>');
    expect(html).toContain('data-issue="0005-punish-judge-age.md"');
    expect(html).toContain('href="https://example.org"');
    expect(renderMarkdown('at https://a.example/x, and <https://b.example>')).toContain('<a href="https://a.example/x" target="_blank" rel="noopener">https://a.example/x</a>,');
    expect(renderMarkdown('[label](https://c.example)')).toBe('<p><a href="https://c.example" target="_blank" rel="noopener">label</a></p>');
  });
});
