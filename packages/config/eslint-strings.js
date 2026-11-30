const textProps = new Set([
    'label',
    'title',
    'placeholder',
    'hint',
    'description',
    'aria-label',
    'aria-description',
    'alt',
]);
const words = /[A-Za-z]{2,}/;
const verbatim = new Set(['Content']);

const contentClass = (opening) =>
    opening.attributes.some(
        (a) =>
            a.type === 'JSXAttribute' &&
            a.name.name === 'className' &&
            a.value?.type === 'Literal' &&
            /\bpetal-content\b/.test(String(a.value.value)),
    );

const inVerbatim = (node) =>
    node.parent?.type === 'JSXElement' &&
    (verbatim.has(node.parent.openingElement.name.name) ||
        contentClass(node.parent.openingElement));

const report = (context, node) =>
    context.report({ node, message: 'Move interface text into @petal/strings.' });

export const noUiLiterals = {
    meta: { type: 'suggestion', schema: [] },
    create(context) {
        return {
            JSXText(node) {
                if (words.test(node.value) && !inVerbatim(node)) report(context, node);
            },
            JSXAttribute(node) {
                const name = node.name.name;
                if (typeof name !== 'string' || !textProps.has(name) || !node.value) return;
                const value =
                    node.value.type === 'JSXExpressionContainer'
                        ? node.value.expression
                        : node.value;
                if (
                    value.type === 'Literal' &&
                    typeof value.value === 'string' &&
                    words.test(value.value)
                )
                    report(context, value);
                if (
                    value.type === 'TemplateLiteral' &&
                    value.quasis.some((q) => words.test(q.value.cooked ?? ''))
                )
                    report(context, value);
            },
        };
    },
};

export const stringsPlugin = { rules: { 'no-ui-literals': noUiLiterals } };
