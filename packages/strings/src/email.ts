export const email = {
    verify: {
        subject: 'Verify your Petal email',
        intro: (name: string) => `Welcome to Petal, ${name}.`,
        action: 'Verify email',
    },
    reset: {
        subject: 'Reset your Petal password',
        intro: 'Someone asked to reset the password for your Petal account. If it was not you, ignore this email.',
        action: 'Choose a new password',
    },
    existingAccount: {
        subject: 'You already have a Petal account',
        intro: 'Someone tried to create a Petal account with this email, but you already have one. If it was you, sign in instead; use "forgot password" on the sign-in page if you need a new password. If it was not you, you can ignore this email.',
        action: 'Sign in',
    },
} as const;
