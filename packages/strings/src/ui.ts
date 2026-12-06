export const ui = {
    dialog: { close: 'Close', esc: 'Esc' },
    unsaved: {
        message: 'You have unsaved changes',
        reset: 'Reset',
        save: 'Save',
        confirmTitle: 'Unsaved changes',
        confirmBody: 'Save your changes before you leave?',
        keep: 'Keep editing',
        discard: 'Discard',
    },
    errorFallback: 'Something went wrong. Try again.',
    errors: {
        network: "Can't reach Petal. Check your connection.",
        timeout: "Petal didn't answer in time. Try again.",
        internal: 'Something went wrong on our end. Try again.',
    },
} as const;
