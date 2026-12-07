import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pastes = pgTable(
  'pastes',
  {
    id: text('id').primaryKey(),
    content: text('content').notNull(),
    title: text('title'),
    language: text('language').default('plaintext').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    maxViews: integer('max_views'),
    viewCount: integer('view_count').default(0).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [
    index('pastes_expires_at_idx').on(table.expiresAt),
    index('pastes_created_at_idx').on(table.createdAt),
    index('pastes_user_id_idx').on(table.userId),
    check('pastes_view_count_non_negative', sql`${table.viewCount} >= 0`),
    check(
      'pastes_max_views_positive',
      sql`${table.maxViews} IS NULL OR ${table.maxViews} > 0`
    ),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  pastes: many(pastes),
}));

export const pastesRelations = relations(pastes, ({ one }) => ({
  author: one(users, {
    fields: [pastes.userId],
    references: [users.id],
  }),
}));

export type UserRecord = typeof users.$inferSelect;
export type PasteRecord = typeof pastes.$inferSelect;
export type NewPasteRecord = typeof pastes.$inferInsert;
