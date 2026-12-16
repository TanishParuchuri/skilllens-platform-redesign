import {
  boolean, index, integer, jsonb, pgEnum, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, ts, updatedAt } from './common'
import { institutions } from './tenancy'

export const ticketStatus = pgEnum('ticket_status', ['open', 'pending', 'resolved', 'closed'])
export const ticketPriority = pgEnum('ticket_priority', ['low', 'normal', 'high', 'urgent'])

export const supportTickets = pgTable('support_tickets', {
  id: id(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'set null' }),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull().default('general'),
  status: ticketStatus('status').notNull().default('open'),
  priority: ticketPriority('priority').notNull().default('normal'),
  assignedTo: uuid('assigned_to').references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('tickets_status_idx').on(t.status, t.createdAt)])

export const ticketMessages = pgTable('ticket_messages', {
  id: id(),
  ticketId: uuid('ticket_id').notNull().references(() => supportTickets.id, { onDelete: 'cascade' }),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  body: text('body').notNull(),
  internal: boolean('internal').notNull().default(false),
  createdAt: createdAt(),
})

export const suggestionStatus = pgEnum('suggestion_status', ['new', 'under_review', 'planned', 'done', 'declined'])

export const userSuggestions = pgTable('user_suggestions', {
  id: id(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  category: text('category').notNull(), // board | subject | feature | content | other
  title: text('title').notNull(),
  body: text('body'),
  status: suggestionStatus('status').notNull().default('new'),
  adminNote: text('admin_note'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const notifications = pgTable('notifications', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  readAt: ts('read_at'),
  createdAt: createdAt(),
}, t => [index('notifications_user_idx').on(t.userId, t.readAt)])

export const chatbotConversations = pgTable('chatbot_conversations', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  context: jsonb('context').$type<Record<string, unknown>>().notNull().default({}),
  title: text('title'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('chat_conv_user_idx').on(t.userId, t.updatedAt)])

export const chatbotMessages = pgTable('chatbot_messages', {
  id: id(),
  conversationId: uuid('conversation_id').notNull().references(() => chatbotConversations.id, { onDelete: 'cascade' }),
  role: text('role').notNull(), // user | assistant | system
  content: text('content').notNull(),
  citations: jsonb('citations').$type<{ kind: string; id: string; title: string }[]>().notNull().default([]),
  provider: text('provider'),
  model: text('model'),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  createdAt: createdAt(),
})

export const auditLogs = pgTable('audit_logs', {
  id: id(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  before: jsonb('before').$type<Record<string, unknown>>(),
  after: jsonb('after').$type<Record<string, unknown>>(),
  ip: text('ip'),
  createdAt: createdAt(),
}, t => [
  index('audit_logs_entity_idx').on(t.entityType, t.entityId),
  index('audit_logs_actor_idx').on(t.actorId, t.createdAt),
])

/** Key/value system configuration editable by admins (feature flags, email sender, AI provider…). */
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: updatedAt(),
})

/** Editable website copy blocks (CMS for the public site). */
export const siteContent = pgTable('site_content', {
  id: id(),
  key: text('key').notNull(),
  locale: text('locale').notNull().default('en-IN'),
  content: jsonb('content').$type<Record<string, unknown>>().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('site_content_key_uq').on(t.key, t.locale)])
