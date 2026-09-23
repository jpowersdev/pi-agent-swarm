import { Schema } from 'effect'
import { AsyncData } from 'foldkit'
import { defineTaggedUnion } from 'foldkit/schema'

import * as Session from './domain/session'
import { AppRoute } from './route'

export const SessionsData = AsyncData.Schema(
  Schema.Array(Session.Session),
  Schema.String,
)
export const HistoryData = AsyncData.Schema(
  Schema.Array(Session.HistoryEntry),
  Schema.String,
)

export const LiveEntry = defineTaggedUnion({
  User: { id: Schema.String, text: Schema.String },
  Assistant: {
    id: Schema.String,
    messageSequence: Schema.Number,
    text: Schema.String,
  },
  Tool: {
    id: Schema.String,
    toolName: Schema.String,
    state: Schema.Literals(['Started', 'Finished']),
    isError: Schema.Boolean,
  },
})
export type LiveEntry = typeof LiveEntry.Type

export const Model = Schema.Struct({
  route: AppRoute,
  sessions: SessionsData.schema,
  history: HistoryData.schema,
  maybeActiveRun: Schema.Option(Session.PromptRun),
  maybeLastRun: Schema.Option(Session.PromptRun),
  live: Schema.Array(LiveEntry),
  draft: Schema.String,
  isCreatingSession: Schema.Boolean,
  maybeSubmitting: Schema.Option(Schema.String),
  maybeError: Schema.Option(Schema.String),
})
export type Model = typeof Model.Type
