import { describe, it, expect } from 'vitest';
import type { ReactElement } from 'react';
import { linkify } from '@/utils/linkify';

function isLink(r: string | ReactElement | undefined): r is ReactElement {
  return typeof r === 'object' && r?.type === 'a';
}

// linkify's return items are typed as `string | ReactElement`; these tests
// only ever call this on entries already known (by construction) to be links.
function asLink(r: string | ReactElement | undefined): ReactElement {
  return r as ReactElement;
}

describe('linkify', () => {
  it('returns plain text as a string segment when no URL present', () => {
    const result = linkify('hello world');
    expect(result).toEqual(['hello world']);
  });

  // ── Explicit URLs ──────────────────────────────────────────────────────────

  it('converts an https:// URL to a React element', () => {
    const result = linkify('https://example.com');
    expect(result).toHaveLength(1);
    expect(asLink(result[0]).type).toBe('a');
    expect(asLink(result[0]).props.href).toBe('https://example.com');
  });

  it('converts an http:// URL to a React element', () => {
    const result = linkify('http://example.com/path');
    expect(asLink(result[0]).props.href).toBe('http://example.com/path');
  });

  it('splits text around an inline https URL', () => {
    const result = linkify('check this out https://example.com please');
    expect(result).toHaveLength(3);
    expect(result[0]).toBe('check this out ');
    expect(asLink(result[1]).type).toBe('a');
    expect(result[2]).toBe(' please');
  });

  it('handles multiple explicit URLs in one message', () => {
    const result = linkify('see https://a.com and https://b.com');
    const links = result.filter(isLink);
    expect(links).toHaveLength(2);
    expect(asLink(links[0]).props.href).toBe('https://a.com');
    expect(asLink(links[1]).props.href).toBe('https://b.com');
  });

  // ── Bare domains ───────────────────────────────────────────────────────────

  it('linkifies a bare domain (example.com)', () => {
    const result = linkify('visit example.com for info');
    const links = result.filter(isLink);
    expect(links).toHaveLength(1);
    expect(asLink(links[0]).props.href).toBe('https://example.com');
    expect(asLink(links[0]).props.children).toBe('example.com');
  });

  it('linkifies a subdomain (sub.domain.io)', () => {
    const result = linkify('check sub.domain.io');
    const links = result.filter(isLink);
    expect(links).toHaveLength(1);
    expect(asLink(links[0]).props.href).toBe('https://sub.domain.io');
  });

  it('linkifies a bare domain with a path (example.com/path)', () => {
    const result = linkify('go to example.com/docs now');
    const links = result.filter(isLink);
    expect(links).toHaveLength(1);
    expect(asLink(links[0]).props.href).toBe('https://example.com/docs');
  });

  it('linkifies mixed-case bare domains (React.dev)', () => {
    const result = linkify('see React.dev');
    const links = result.filter(isLink);
    expect(links).toHaveLength(1);
    expect(asLink(links[0]).props.href).toBe('https://React.dev');
  });

  it('does not double-linkify an https:// URL that also matches the bare pattern', () => {
    const result = linkify('https://example.com');
    expect(result.filter(isLink)).toHaveLength(1);
    expect(asLink(result[0]).props.href).toBe('https://example.com');
  });

  it('does not linkify version numbers like 1.5 (no letters after dot)', () => {
    const result = linkify('version 1.5 is out');
    expect(result.filter(isLink)).toHaveLength(0);
  });

  it('does not linkify plain words without a dot', () => {
    const result = linkify('hello world');
    expect(result.filter(isLink)).toHaveLength(0);
  });

  // ── Shared link attributes ─────────────────────────────────────────────────

  it('links open in a new tab with noopener', () => {
    const result = linkify('https://example.com');
    expect(asLink(result[0]).props.target).toBe('_blank');
    expect(asLink(result[0]).props.rel).toBe('noopener noreferrer');
  });

  it('bare domain links also open in a new tab with noopener', () => {
    const result = linkify('example.com');
    expect(asLink(result[0]).props.target).toBe('_blank');
    expect(asLink(result[0]).props.rel).toBe('noopener noreferrer');
  });

  it('returns empty array for empty string', () => {
    expect(linkify('')).toEqual([]);
  });
});
