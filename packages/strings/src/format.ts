const rules = new Intl.PluralRules('en');

export function plural(count: number, forms: { one: string; other: string }): string {
    return (rules.select(count) === 'one' ? forms.one : forms.other).replaceAll('#', String(count));
}

export function fill(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
}

export function list(items: string[]): string {
    return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(items);
}
