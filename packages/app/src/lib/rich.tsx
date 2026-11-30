import { Fragment, type ReactNode } from 'react';

export function rich(template: string, values: Record<string, ReactNode>): ReactNode {
    return template
        .split(/\{(\w+)\}/)
        .map((part, i) => (
            <Fragment key={i}>{i % 2 ? (values[part] ?? `{${part}}`) : part}</Fragment>
        ));
}

export function named(template: string, values: Record<string, string>): ReactNode {
    return rich(
        template,
        Object.fromEntries(
            Object.entries(values).map(([k, v]) => [k, <Content key={k}>{v}</Content>]),
        ),
    );
}

export function Content({ children }: { children: ReactNode }) {
    return <span className="petal-content">{children}</span>;
}
