import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { HttpApiBuilder } from "effect/unstable/httpapi"

import * as SessionApi from "./SessionApi.js"
import * as SwarmSessions from "./SwarmSessions.js"

export const layer = HttpApiBuilder.group(
  SessionApi.Api,
  "sessions",
  Effect.fn("SessionApi.handlers")(function* (handlers) {
    const sessions = yield* SwarmSessions.Service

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
      })
    })
  })
)
