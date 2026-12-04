import { useMemo, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { replaceMentions } from '@petal/protocol';

const allowed = [
    'p',
    'a',
    'strong',
    'em',
    'del',
    'code',
    'pre',
    'blockquote',
    'ul',
    'ol',
    'li',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'br',
    'hr',
];

const MENTION_PREFIX = 'mention:';

const urlTransform = (url: string) =>
    url.startsWith(MENTION_PREFIX) ? url : defaultUrlTransform(url);

const escapeLabel = (s: string) => s.replace(/[[\]\\]/g, '\\$&');

const heading = ({ children }: { children?: ReactNode }) => (
    <p className="font-bold">
        <span className="text-accent"># </span>
        {children}
    </p>
);

const baseComponents: Components = {
    code: ({ children }) => <code className="rounded-[3px] bg-bg-3 px-[0.5ch]">{children}</code>,
    pre: ({ children }) => (
        <pre className="my-1 overflow-x-auto border-l-2 border-accent/60 bg-bg-2 px-[1ch] py-1 [&_code]:bg-transparent [&_code]:p-0">
            {children}
        </pre>
    ),
    blockquote: ({ children }) => (
        <blockquote className="flow-root border-l-2 border-line pl-[1ch] text-dim">
            {children}
        </blockquote>
    ),
    // flow-root keeps block content beside the inline layout's floated author name.
    ul: ({ children }) => <ul className="flow-root list-['-_'] pl-[2ch]">{children}</ul>,
    ol: ({ children }) => <ol className="flow-root list-decimal pl-[3ch]">{children}</ol>,
    hr: () => <hr className="my-1 border-line" />,
    h1: heading,
    h2: heading,
    h3: heading,
    h4: heading,
    h5: heading,
    h6: heading,
};

export function Markdown({
    children,
    meId,
    displayName,
}: {
    children: string;
    meId?: string;
    displayName?(userId: string): string;
}) {
    const components = useMemo<Components>(
        () => ({
            ...baseComponents,
            a: ({ href, children: label }) => {
                if (href?.startsWith(MENTION_PREFIX)) {
                    const isMe = href.slice(MENTION_PREFIX.length) === meId;
                    return (
                        <span
                            className={
                                isMe
                                    ? 'rounded-[3px] bg-accent px-[0.5ch] text-accent-ink'
                                    : 'rounded-[3px] bg-accent/15 px-[0.5ch] text-accent'
                            }
                        >
                            {label}
                        </span>
                    );
                }
                return (
                    <a
                        href={href}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-blue underline underline-offset-2 [-webkit-touch-callout:default]"
                    >
                        {label}
                    </a>
                );
            },
        }),
        [meId],
    );
    const source = displayName
        ? replaceMentions(
              children,
              (id) => `[@${escapeLabel(displayName(id))}](${MENTION_PREFIX}${id})`,
          )
        : children;
    return (
        <div
            data-markdown
            className="petal-content min-w-0 break-words [&>*+*]:mt-1 [&>p+p]:mt-[1lh]"
        >
            <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkBreaks]}
                allowedElements={allowed}
                unwrapDisallowed
                urlTransform={urlTransform}
                components={components}
            >
                {source}
            </ReactMarkdown>
        </div>
    );
}
