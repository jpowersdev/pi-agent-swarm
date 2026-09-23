import { Schema } from 'effect'
import { defineMessageUnion } from 'foldkit/message'
import { UrlRequest } from 'foldkit/navigation'
import { Url } from 'foldkit/url'

import * as Session from './domain/session'

export const Message = defineMessageUnion({
  ClickedLink: { request: UrlRequest },
  ChangedUrl: { url: Url },
  ClickedNewSession: {},
  UpdatedDraft: { value: Schema.String },
  SubmittedPrompt: {},
  ClickedAbort: { promptId: Schema.String },
  SucceededFetchSessions: { sessions: Schema.Array(Session.Session) },
  FailedFetchSessions: { error: Schema.String },
  SucceededFetchHistory: {
    sessionId: Schema.String,
    history: Schema.Array(Session.HistoryEntry),
  },
  FailedFetchHistory: { sessionId: Schema.String, error: Schema.String },
  SucceededFetchPromptRuns: {
    sessionId: Schema.String,
    runs: Schema.Array(Session.PromptRun),
  },
  FailedFetchPromptRuns: { sessionId: Schema.String, error: Schema.String },
  SucceededCreateSession: { session: Session.Session },
  FailedCreateSession: { error: Schema.String },
  SucceededSubmitPrompt: { sessionId: Schema.String, run: Session.PromptRun },
  FailedSubmitPrompt: {
    sessionId: Schema.String,
    text: Schema.String,
    error: Schema.String,
  },
  SucceededAbortPrompt: { sessionId: Schema.String, run: Session.PromptRun },
  FailedAbortPrompt: { sessionId: Schema.String, error: Schema.String },
  ConnectedSessionEvents: { sessionId: Schema.String },
  FailedWatchSessionEvents: { sessionId: Schema.String },
  ReceivedSessionFrame: { sessionId: Schema.String, frame: Session.Frame },
  TickedPromptRun: { sessionId: Schema.String },
  CompletedScrollToLatest: {},
  CompletedNavigateInternal: {},
  CompletedLoadExternal: {},
})
export type Message = typeof Message.Type
