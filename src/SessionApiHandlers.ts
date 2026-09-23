import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { HttpApiBuilder } from "effect/unstable/httpapi"

import * as ConversationHistory from "./ConversationHistory.js"
import * as SessionApi from "./SessionApi.js"
import * as SwarmSessions from "./SwarmSessions.js"
import * as SessionPrompts from "./SessionPrompts.js"

export const layer = HttpApiBuilder.group(
  SessionApi.Api,
  "sessions",
  Effect.fn("SessionApi.handlers")(function* (handlers) {
    const sessions = yield* SwarmSessions.Service
    const prompts = yield* SessionPrompts.Service

    const requireSession = Effect.fn("SessionApi.requireSession")(function* (id) {
      const session = yield* sessions.get(id).pipe(Effect.orDie)
      if (Option.isNone(session)) return yield* new SessionApi.NotFound({ id })
      return session.value
    })

    return handlers.handleAll({
      list: () => sessions.list().pipe(Effect.orDie),
      create: () => sessions.create().pipe(Effect.orDie),
      get: ({ params }) => requireSession(params.id),
      jsonl: Effect.fn("SessionApi.jsonl")(function* ({ params }) {
        yield* requireSession(params.id)
        return yield* sessions.jsonl(params.id).pipe(Effect.orDie)
      }),
      history: Effect.fn("SessionApi.history")(function* ({ params }) {
        yield* requireSession(params.id)
        const jsonl = yield* sessions.jsonl(params.id).pipe(Effect.orDie)
        return yield* ConversationHistory.project(jsonl, params.id).pipe(Effect.orDie)
      }),
      submit: Effect.fn("SessionApi.submit")(function* ({ params, payload }) {
        yield* requireSession(params.id)
        return yield* prompts.submit(params.id, payload.text).pipe(
          Effect.catchTag("PromptRunsError", Effect.die)
        )
      }),
      listPrompts: Effect.fn("SessionApi.listPrompts")(function* ({ params }) {
        yield* requireSession(params.id)
        return yield* prompts.list(params.id).pipe(Effect.orDie)
      }),
      getPrompt: Effect.fn("SessionApi.getPrompt")(function* ({ params }) {
        yield* requireSession(params.id)
        const prompt = yield* prompts.get(params.id, params.promptId).pipe(Effect.orDie)
        if (Option.isNone(prompt)) return yield* new SessionApi.PromptNotFound({ promptId: params.promptId })
        return prompt.value
      }),
      abortPrompt: Effect.fn("SessionApi.abortPrompt")(function* ({ params }) {
        yield* requireSession(params.id)
        const prompt = yield* prompts.abort(params.id, params.promptId).pipe(Effect.orDie)
        if (Option.isNone(prompt)) return yield* new SessionApi.PromptNotFound({ promptId: params.promptId })
        return prompt.value
      })
    })
  })
)
