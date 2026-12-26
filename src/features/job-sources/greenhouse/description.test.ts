import { describe, expect, it } from 'vitest';

import { greenhouseHtmlToText, shortenPreview } from './description';

describe('Greenhouse description normalization', () => {
  it('converts HTML, entities, and excessive whitespace into readable text', () => {
    expect(
      greenhouseHtmlToText('<p>Hello &amp; welcome</p><p>Second&nbsp;paragraph<br>line two</p>'),
    ).toBe('Hello & welcome\n\nSecond paragraph\nline two');
  });

  it('normalizes nested tags, lists, malformed markup, and plain text without rendering tags', () => {
    expect(
      greenhouseHtmlToText(
        '<div><h2>Title</h2><p>First <strong>paragraph</strong></p><ul><li>One</li><li>Two &amp; three</li></ul></div>',
      ),
    ).toBe('Title\n\nFirst paragraph\n\nOne\n\nTwo & three');
    expect(greenhouseHtmlToText('<div>Incomplete <p>content')).toBe('Incomplete\ncontent');
    expect(greenhouseHtmlToText('Plain&nbsp;text &amp; details')).toBe('Plain text & details');
  });

  it('reads HTML sent with its tags escaped, and accents sent as entities', () => {
    const text =
      'Requisitos & diferenciais\n\nExperiência com "React" – 3 anos\n\nInglês não é obrigatório';
    const html =
      '<div class="content"><h2>Requisitos &amp; diferenciais</h2><ul><li>Experi&ecirc;ncia com &quot;React&quot; &ndash; 3 anos</li><li>Ingl&ecirc;s n&atilde;o &eacute; obrigat&oacute;rio</li></ul></div>';
    const escaped = html
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    expect(greenhouseHtmlToText(html)).toBe(text);
    expect(greenhouseHtmlToText(escaped)).toBe(text);
    // The collection compares the stored text with the new one: cleaning twice changes nothing.
    expect(greenhouseHtmlToText(text)).toBe(text);
    expect(greenhouseHtmlToText('Menos de 5 < 10 e > 2')).toBe('Menos de 5 < 10 e > 2');
  });

  it('keeps a numeric entity outside Unicode instead of failing', () => {
    expect(greenhouseHtmlToText('A &#99999999; B &#x110000; C &#233;')).toBe(
      'A &#99999999; B &#x110000; C é',
    );
  });

  it('handles missing content and limits a UI preview', () => {
    expect(greenhouseHtmlToText(null)).toBeNull();
    expect(shortenPreview('123456', 4)).toBe('1234…');
  });
});
