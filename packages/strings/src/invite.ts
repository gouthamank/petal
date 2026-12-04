import { plural } from './format';

export const invite = {
    title: 'Invite',
    loading: 'Loading invite…',
    unavailable: 'Invite unavailable',
    invalid: 'This invite is invalid or has expired. Ask whoever sent it for a new one.',
    goHome: 'Go to Petal',
    invited: "You're invited",
    invitedTo: "You're invited to",
    online: (n: number) => plural(n, { one: '# online', other: '# online' }),
    members: (n: number) => plural(n, { one: '# member', other: '# members' }),
    joining: 'Joining…',
    join: 'Join {server}',
    createAccount: 'Create account',
    signIn: 'Sign in',
    joiningAs: 'Joining as {name}',
} as const;
