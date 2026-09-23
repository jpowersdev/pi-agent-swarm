import { Schema } from 'effect'

export const Session = Schema.Struct({
  id: Schema.String,
  createdAt: Schema.Number,
})
export type Session = typeof Session.Type

export const HistoryEntry = Schema.Struct({
  id: Schema.String,
  role: Schema.Literals(['user', 'assistant', 'tool']),
  text: Schema.String,
  toolName: Schema.NullOr(Schema.String),
  isError: Schema.Boolean,
  timestamp: Schema.String,
})
export type HistoryEntry = typeof HistoryEntry.Type

export const PromptRun = Schema.Struct({
  id: Schema.String,
  sessionId: Schema.String,
  text: Schema.String,
  state: Schema.Literals([
    'accepted',
    'running',
    'completed',
    'failed',
    'aborted',
  ]),
  createdAt: Schema.Number,
  finishedAt: Schema.NullOr(Schema.Number),
  finalCommit: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
})
export type PromptRun = typeof PromptRun.Type

export const Status = Schema.TaggedStruct('Status', {
  sequence: Schema.Number,
  status: Schema.Literals(['idle', 'streaming']),
})
export const MessageStart = Schema.TaggedStruct('MessageStart', {
  sequence: Schema.Number,
  messageSequence: Schema.Number,
})
export const MessageDelta = Schema.TaggedStruct('MessageDelta', {
  sequence: Schema.Number,
  messageSequence: Schema.Number,
  delta: Schema.String,
})
export const MessageEnd = Schema.TaggedStruct('MessageEnd', {
  sequence: Schema.Number,
  messageSequence: Schema.Number,
  content: Schema.String,
  stopReason: Schema.String,
})
const ToolStarted = Schema.TaggedStruct('ToolStarted', {
  sequence: Schema.Number,
  toolName: Schema.String,
})
const ToolFinished = Schema.TaggedStruct('ToolFinished', {
  sequence: Schema.Number,
  toolName: Schema.String,
  isError: Schema.Boolean,
})

export const Frame = Schema.Union([
  Status,
  MessageStart,
  MessageDelta,
  MessageEnd,
  ToolStarted,
  ToolFinished,
])
export type Frame = typeof Frame.Type
