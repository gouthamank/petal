import {
    boolean,
    foreignKey,
    index,
    integer,
    pgEnum,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uniqueIndex,
    uuid,
    type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
    activityPolicies,
    channelKinds,
    dmPolicies,
    friendRequestPolicies,
    selectableStatuses,
} from '@petal/protocol';

const timestamps = {
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
        .notNull()
        .defaultNow()
        .$onUpdate(() => new Date()),
};

export const user = pgTable(
    'user',
    {
        id: text('id').primaryKey(),
        name: text('name').notNull(),
        username: text('username').notNull(),
        usernameChangedAt: timestamp('username_changed_at', { withTimezone: true }),
        email: text('email').notNull().unique(),
        emailVerified: boolean('email_verified').notNull().default(false),
        image: text('image'),
        status: text('status', { enum: selectableStatuses }).notNull().default('online'),
        statusText: text('status_text'),
        dmPolicy: text('dm_policy', { enum: dmPolicies }).notNull().default('servers'),
        friendRequestPolicy: text('friend_request_policy', { enum: friendRequestPolicies })
            .notNull()
            .default('everyone'),
        activityPolicy: text('activity_policy', { enum: activityPolicies })
            .notNull()
            .default('friends'),
        ...timestamps,
    },
    (t) => [uniqueIndex('user_username_lower').on(sql`lower(${t.username})`)],
);

export const session = pgTable(
    'session',
    {
        id: text('id').primaryKey(),
        token: text('token').notNull().unique(),
        expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
        ipAddress: text('ip_address'),
        userAgent: text('user_agent'),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        ...timestamps,
    },
    (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
    'account',
    {
        id: text('id').primaryKey(),
        accountId: text('account_id').notNull(),
        providerId: text('provider_id').notNull(),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        accessToken: text('access_token'),
        refreshToken: text('refresh_token'),
        idToken: text('id_token'),
        accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
        refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
        scope: text('scope'),
        password: text('password'),
        ...timestamps,
    },
    (t) => [index('account_user_id_idx').on(t.userId)],
);

export const verification = pgTable(
    'verification',
    {
        id: text('id').primaryKey(),
        identifier: text('identifier').notNull(),
        value: text('value').notNull(),
        expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
        ...timestamps,
    },
    (t) => [index('verification_identifier_idx').on(t.identifier)],
);

export const channelType = pgEnum('channel_type', channelKinds);

export const servers = pgTable('servers', {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    icon: text('icon'),
    ownerId: text('owner_id')
        .notNull()
        .references(() => user.id, { onDelete: 'cascade' }),
    ...timestamps,
});

export const serverMembers = pgTable(
    'server_members',
    {
        serverId: uuid('server_id')
            .notNull()
            .references(() => servers.id, { onDelete: 'cascade' }),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        serverMuted: boolean('server_muted').notNull().default(false),
        serverDeafened: boolean('server_deafened').notNull().default(false),
        joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        primaryKey({ columns: [t.serverId, t.userId] }),
        index('server_members_user_idx').on(t.userId),
    ],
);

export const channels = pgTable(
    'channels',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        serverId: uuid('server_id').references(() => servers.id, { onDelete: 'cascade' }),
        type: channelType('type').notNull(),
        name: text('name').notNull(),
        topic: text('topic'),
        position: integer('position').notNull(),
        dmKey: text('dm_key').unique(),
        ...timestamps,
    },
    (t) => [index('channels_server_idx').on(t.serverId)],
);

export const dmParticipants = pgTable(
    'dm_participants',
    {
        channelId: uuid('channel_id')
            .notNull()
            .references(() => channels.id, { onDelete: 'cascade' }),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        hidden: boolean('hidden').notNull().default(false),
        joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        primaryKey({ columns: [t.channelId, t.userId] }),
        index('dm_participants_user_idx').on(t.userId),
    ],
);

export const invites = pgTable(
    'invites',
    {
        code: text('code').primaryKey(),
        serverId: uuid('server_id')
            .notNull()
            .references(() => servers.id, { onDelete: 'cascade' }),
        creatorId: text('creator_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        maxUses: integer('max_uses'),
        uses: integer('uses').notNull().default(0),
        expiresAt: timestamp('expires_at', { withTimezone: true }),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index('invites_server_idx').on(t.serverId)],
);

export const messages = pgTable(
    'messages',
    {
        id: uuid('id').primaryKey(),
        channelId: uuid('channel_id')
            .notNull()
            .references(() => channels.id, { onDelete: 'cascade' }),
        authorId: text('author_id').references(() => user.id, { onDelete: 'set null' }),
        content: text('content'),
        replyToId: uuid('reply_to_id').references((): AnyPgColumn => messages.id, {
            onDelete: 'set null',
        }),
        threadId: uuid('thread_id').references((): AnyPgColumn => messages.id, {
            onDelete: 'cascade',
        }),
        mentions: text('mentions')
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),
        editedAt: timestamp('edited_at', { withTimezone: true }),
        deletedAt: timestamp('deleted_at', { withTimezone: true }),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        nonce: text('nonce'),
    },
    (t) => [
        index('messages_channel_id_idx').on(t.channelId, t.id),
        index('messages_thread_id_idx').on(t.threadId, t.id),
        uniqueIndex('messages_author_nonce_idx').on(t.authorId, t.nonce),
    ],
);

export const reactions = pgTable(
    'reactions',
    {
        messageId: uuid('message_id')
            .notNull()
            .references(() => messages.id, { onDelete: 'cascade' }),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        emoji: text('emoji').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.messageId, t.userId, t.emoji] })],
);

export const attachments = pgTable(
    'attachments',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        uploaderId: text('uploader_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        channelId: uuid('channel_id')
            .notNull()
            .references(() => channels.id, { onDelete: 'cascade' }),
        messageId: uuid('message_id').references(() => messages.id, { onDelete: 'cascade' }),
        key: text('key').notNull(),
        name: text('name').notNull(),
        size: integer('size').notNull(),
        mime: text('mime').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index('attachments_message_idx').on(t.messageId)],
);

export const channelReads = pgTable(
    'channel_reads',
    {
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        channelId: uuid('channel_id')
            .notNull()
            .references(() => channels.id, { onDelete: 'cascade' }),
        lastReadId: uuid('last_read_id'),
    },
    (t) => [primaryKey({ columns: [t.userId, t.channelId] })],
);

// One row per pair, stored with the smaller id first so a pair can't appear twice.
export const friendships = pgTable(
    'friendships',
    {
        userLow: text('user_low')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        userHigh: text('user_high')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        requesterId: text('requester_id').notNull(),
        accepted: boolean('accepted').notNull().default(false),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    },
    (t) => [
        primaryKey({ columns: [t.userLow, t.userHigh] }),
        index('friendships_high_idx').on(t.userHigh),
    ],
);

export const blocks = pgTable(
    'blocks',
    {
        blockerId: text('blocker_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        blockedId: text('blocked_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        primaryKey({ columns: [t.blockerId, t.blockedId] }),
        index('blocks_blocked_idx').on(t.blockedId),
    ],
);

export const roles = pgTable(
    'roles',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        serverId: uuid('server_id')
            .notNull()
            .references(() => servers.id, { onDelete: 'cascade' }),
        name: text('name').notNull(),
        color: text('color'),
        position: integer('position').notNull(),
        permissions: integer('permissions').notNull(),
        everyone: boolean('everyone').notNull().default(false),
        hoist: boolean('hoist').notNull().default(false),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index('roles_server_idx').on(t.serverId)],
);

export const memberRoles = pgTable(
    'member_roles',
    {
        serverId: uuid('server_id').notNull(),
        userId: text('user_id').notNull(),
        roleId: uuid('role_id')
            .notNull()
            .references(() => roles.id, { onDelete: 'cascade' }),
    },
    (t) => [
        primaryKey({ columns: [t.serverId, t.userId, t.roleId] }),
        foreignKey({
            columns: [t.serverId, t.userId],
            foreignColumns: [serverMembers.serverId, serverMembers.userId],
        }).onDelete('cascade'),
    ],
);

export const channelOverrides = pgTable(
    'channel_overrides',
    {
        channelId: uuid('channel_id')
            .notNull()
            .references(() => channels.id, { onDelete: 'cascade' }),
        roleId: uuid('role_id')
            .notNull()
            .references(() => roles.id, { onDelete: 'cascade' }),
        allow: integer('allow').notNull().default(0),
        deny: integer('deny').notNull().default(0),
    },
    (t) => [primaryKey({ columns: [t.channelId, t.roleId] })],
);
