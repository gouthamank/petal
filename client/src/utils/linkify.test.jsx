import { describe, it, expect } from 'vitest';
import { linkify } from './linkify';

describe('linkify', () => {
  it('returns plain text as a string segment', () => {
    const result = linkify('hello world');
    expect(result).toEqual(['hello world']);
  });

  it('converts a standalone URL to a React element', () => {
    const result = linkify('https://example.com');
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('a');
    expect(result[0].props.href).toBe('https://example.com');
  });

  it('splits text around an inline URL', () => {
    const result = linkify('check this out https://example.com please');
    expect(result).toHaveLength(3);
    expect(result[0]).toBe('check this out ');
    expect(result[1].type).toBe('a');
    expect(result[2]).toBe(' please');
  });

  it('handles multiple URLs in one message', () => {
    const result = linkify('see https://a.com and https://b.com');
    const links = result.filter((r) => r?.type === 'a');
    expect(links).toHaveLength(2);
    expect(links[0].props.href).toBe('https://a.com');
    expect(links[1].props.href).toBe('https://b.com');
  });

  it('links open in a new tab with noopener', () => {
    const result = linkify('https://example.com');
    expect(result[0].props.target).toBe('_blank');
    expect(result[0].props.rel).toBe('noopener noreferrer');
  });

  it('does not linkify bare text without a protocol', () => {
    const result = linkify('visit example.com for info');
    expect(result).toEqual(['visit example.com for info']);
  });

  it('returns empty array for empty string', () => {
    const result = linkify('');
    expect(result).toEqual([]);
  });
});
