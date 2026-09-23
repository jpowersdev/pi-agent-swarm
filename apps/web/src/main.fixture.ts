import { Option } from 'effect'

import { PromptRun } from './domain/session'
import { HistoryData, Model, SessionsData } from './model'
import { AppRoute } from './route'

export const conversationModel: Model = {
  route: AppRoute.Conversation({ sessionId: 'session-1' }),
  sessions: SessionsData.Success({ data: [{ id: 'session-1', createdAt: 1 }] }),
  history: HistoryData.Success({ data: [] }),
  maybeActiveRun: Option.none(),
  maybeLastRun: Option.none(),
  live: [],
  draft: '',
  isCreatingSession: false,
  maybeSubmitting: Option.none(),
  maybeError: Option.none(),
}

export const run: PromptRun = {
  id: 'run-1',
  sessionId: 'session-1',
  text: 'Fix the test',
  state: 'accepted',
  createdAt: 1,
  finishedAt: null,
  finalCommit: null,
  error: null,
}
