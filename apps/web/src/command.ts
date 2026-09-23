import { Effect, Schema } from 'effect'
import { HttpClient, HttpClientRequest } from 'effect/unstable/http'
import { Command, Dom, Http } from 'foldkit'
import { load, pushUrl } from 'foldkit/navigation'

import * as Session from './domain/session'
import { Message } from './message'

const requestJson = <S extends Schema.Top>(
  request: HttpClientRequest.HttpClientRequest,
  schema: S,
) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient
    const response = yield* client.execute(request)
    if (response.status < 200 || response.status >= 300) {
      return yield* Effect.fail(`Request failed (HTTP ${response.status})`)
    }
    return yield* Schema.decodeUnknownEffect(schema)(yield* response.json)
  })

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const FetchSessions = Command.define('FetchSessions', {
  messages: [Message.SucceededFetchSessions, Message.FailedFetchSessions],
  execute: requestJson(
    HttpClientRequest.get('/api/sessions'),
    Schema.Array(Session.Session),
  ).pipe(
    Effect.map(sessions => Message.SucceededFetchSessions({ sessions })),
    Effect.catch(error =>
      Effect.succeed(Message.FailedFetchSessions({ error: errorText(error) })),
    ),
    Effect.provide(Http.layer),
  ),
})

export const FetchHistory = Command.define('FetchHistory', {
  args: { sessionId: Schema.String },
  messages: [Message.SucceededFetchHistory, Message.FailedFetchHistory],
  execute: ({ sessionId }) =>
    requestJson(
      HttpClientRequest.get(`/api/sessions/${sessionId}/history`),
      Schema.Array(Session.HistoryEntry),
    ).pipe(
      Effect.map(history =>
        Message.SucceededFetchHistory({ sessionId, history }),
      ),
      Effect.catch(error =>
        Effect.succeed(
          Message.FailedFetchHistory({ sessionId, error: errorText(error) }),
        ),
      ),
      Effect.provide(Http.layer),
    ),
})

export const FetchPromptRuns = Command.define('FetchPromptRuns', {
  args: { sessionId: Schema.String },
  messages: [Message.SucceededFetchPromptRuns, Message.FailedFetchPromptRuns],
  execute: ({ sessionId }) =>
    requestJson(
      HttpClientRequest.get(`/api/sessions/${sessionId}/prompts`),
      Schema.Array(Session.PromptRun),
    ).pipe(
      Effect.map(runs => Message.SucceededFetchPromptRuns({ sessionId, runs })),
      Effect.catch(error =>
        Effect.succeed(
          Message.FailedFetchPromptRuns({ sessionId, error: errorText(error) }),
        ),
      ),
      Effect.provide(Http.layer),
    ),
})

export const CreateSession = Command.define('CreateSession', {
  messages: [Message.SucceededCreateSession, Message.FailedCreateSession],
  execute: requestJson(
    HttpClientRequest.post('/api/sessions'),
    Session.Session,
  ).pipe(
    Effect.map(session => Message.SucceededCreateSession({ session })),
    Effect.catch(error =>
      Effect.succeed(Message.FailedCreateSession({ error: errorText(error) })),
    ),
    Effect.provide(Http.layer),
  ),
})

export const SubmitPrompt = Command.define('SubmitPrompt', {
  args: { sessionId: Schema.String, text: Schema.String },
  messages: [Message.SucceededSubmitPrompt, Message.FailedSubmitPrompt],
  execute: ({ sessionId, text }) =>
    Effect.gen(function* () {
      const request = yield* HttpClientRequest.bodyJson(
        HttpClientRequest.post(`/api/sessions/${sessionId}/prompts`),
        { text },
      )
      const run = yield* requestJson(request, Session.PromptRun)
      return Message.SucceededSubmitPrompt({ sessionId, run })
    }).pipe(
      Effect.catch(error =>
        Effect.succeed(
          Message.FailedSubmitPrompt({
            sessionId,
            text,
            error: errorText(error),
          }),
        ),
      ),
      Effect.provide(Http.layer),
    ),
})

export const AbortPrompt = Command.define('AbortPrompt', {
  args: { sessionId: Schema.String, promptId: Schema.String },
  messages: [Message.SucceededAbortPrompt, Message.FailedAbortPrompt],
  execute: ({ sessionId, promptId }) =>
    requestJson(
      HttpClientRequest.post(
        `/api/sessions/${sessionId}/prompts/${promptId}/abort`,
      ),
      Session.PromptRun,
    ).pipe(
      Effect.map(run => Message.SucceededAbortPrompt({ sessionId, run })),
      Effect.catch(error =>
        Effect.succeed(
          Message.FailedAbortPrompt({ sessionId, error: errorText(error) }),
        ),
      ),
      Effect.provide(Http.layer),
    ),
})

export const ScrollToLatest = Command.define('ScrollToLatest', {
  messages: [Message.CompletedScrollToLatest],
  execute: Dom.scrollIntoViewAfterPaint('#conversation-bottom', {
    block: 'end',
  }).pipe(Effect.ignore, Effect.as(Message.CompletedScrollToLatest())),
})

export const NavigateInternal = Command.define('NavigateInternal', {
  args: { url: Schema.String },
  messages: [Message.CompletedNavigateInternal],
  execute: ({ url }) =>
    pushUrl(url).pipe(Effect.as(Message.CompletedNavigateInternal())),
})

export const LoadExternal = Command.define('LoadExternal', {
  args: { href: Schema.String },
  messages: [Message.CompletedLoadExternal],
  execute: ({ href }) =>
    load(href).pipe(Effect.as(Message.CompletedLoadExternal())),
})
