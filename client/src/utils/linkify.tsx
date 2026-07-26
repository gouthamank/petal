import type { ReactElement } from 'react';

// Matches:
//   1. Explicit URLs: http(s)://...
//   2. Bare domains:  anything with a letter·dot·letter pattern followed by a 2+ letter TLD,
//      optionally with a path (e.g. "example.com", "sub.domain.io/path", "React.dev")
const URL_RE =
  /(https?:\/\/[^\s<>"]+|[a-zA-Z0-9][\w-]*(?:\.[\w-]+)*\.[a-zA-Z]{2,}(?:\/[^\s<>"]*)?)/g;

// Splits text into alternating plain-string and <a> segments.
export function linkify(text: string): (string | ReactElement)[] {
  const parts: (string | ReactElement)[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  URL_RE.lastIndex = 0;

  while ((match = URL_RE.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const raw = match[0];
    // Prepend https:// for bare domains so the href is always absolute
    const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    parts.push(
      <a
        key={match.index}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sol-blue underline underline-offset-2 hover:text-[#1e7dc4] break-all"
      >
        {raw}
      </a>,
    );
    last = match.index + raw.length;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }

  return parts;
}
