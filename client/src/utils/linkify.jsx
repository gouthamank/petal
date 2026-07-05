import React from 'react';

const URL_RE = /https?:\/\/[^\s<>"]+/g;

// Splits text into alternating plain-string and <a> segments.
export function linkify(text) {
  const parts = [];
  let last = 0;
  let match;
  URL_RE.lastIndex = 0;

  while ((match = URL_RE.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const url = match[0];
    parts.push(
      <a
        key={match.index}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sol-blue underline underline-offset-2 hover:text-[#1e7dc4] break-all"
      >
        {url}
      </a>
    );
    last = match.index + url.length;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }

  return parts;
}
