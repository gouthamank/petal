export const hasText = (text: string) => (_: string, el: Element | null) =>
    !!el?.textContent?.includes(text) &&
    ![...el.children].some((c) => c.textContent?.includes(text));
