import { plural } from './format';

export const invite = {
    title: 'Invite',
    loading: 'Loading invite…',
    unavailable: 'Invite unavailable',
    invalid: 'This invite is invalid or has expired.',
    goHome: 'Go to Petal',
    invited: "You're invited",
    members: (n: number) => plural(n, { one: '# member', other: '# members' }),
    joining: 'Joining…',
    join: 'Join {server}',
    signIn: 'Sign in to join',
} as const;
