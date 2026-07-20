import { describe, it, expect } from 'vitest';
import { sanitizeHtml } from './sanitize';

describe('sanitizeHtml', () => {
  it('should encode ampersand', () => {
    expect(sanitizeHtml('foo & bar')).toBe('foo &amp; bar');
  });

  it('should encode less-than sign', () => {
    expect(sanitizeHtml('<script>')).toBe('&lt;script&gt;');
  });

  it('should encode greater-than sign', () => {
    expect(sanitizeHtml('a > b')).toBe('a &gt; b');
  });

  it('should encode double quotes', () => {
    expect(sanitizeHtml('say "hello"')).toBe('say &quot;hello&quot;');
  });

  it('should encode single quotes', () => {
    expect(sanitizeHtml("it's")).toBe('it&#x27;s');
  });

  it('should encode forward slashes', () => {
    expect(sanitizeHtml('path/to/file')).toBe('path&#x2F;to&#x2F;file');
  });

  it('should encode all entities in a combined string', () => {
    const input = `<img src="x" onerror='alert(1)' />&`;
    const expected = '&lt;img src=&quot;x&quot; onerror=&#x27;alert(1)&#x27; &#x2F;&gt;&amp;';
    expect(sanitizeHtml(input)).toBe(expected);
  });

  it('should return empty string for empty input', () => {
    expect(sanitizeHtml('')).toBe('');
  });

  it('should not modify strings without special characters', () => {
    expect(sanitizeHtml('hello world')).toBe('hello world');
  });

  it('should handle multiple consecutive special characters', () => {
    expect(sanitizeHtml('<<<')).toBe('&lt;&lt;&lt;');
    expect(sanitizeHtml('&&&')).toBe('&amp;&amp;&amp;');
  });

  it('should handle a typical XSS payload', () => {
    const xss = '<script>document.cookie</script>';
    const result = sanitizeHtml(xss);
    expect(result).not.toContain('<');
    expect(result).not.toContain('>');
    expect(result).toBe('&lt;script&gt;document.cookie&lt;&#x2F;script&gt;');
  });

  it('should handle event handler injection attempts', () => {
    const input = '" onmouseover="alert(1)"';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('"');
    expect(result).toBe('&quot; onmouseover=&quot;alert(1)&quot;');
  });
});
