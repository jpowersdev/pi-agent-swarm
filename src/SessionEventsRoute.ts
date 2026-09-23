import { Session } from "@jpowersdev/effect-pi"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpServerResponse from "effect/unstable/http/HttpServerResponse"

import * as SessionEvents from "./SessionEvents.js"
import * as SwarmSessions from "./SwarmSessions.js"

const encoder = new TextEncoder()

export const layer = Layer.effectDiscard(Effect.gen(function* () {
  const sessions = yield* SwarmSessions.Service
  const events = yield* SessionEvents.Service
  const router = yield* HttpRouter.HttpRouter

  yield* router.add("GET", "/sessions/:id/events", Effect.gen(function* () {
    const params = yield* HttpRouter.params
    const id = yield* Schema.decodeUnknownEffect(Session.Id)(params["id"]).pipe(Effect.option)
    if (Option.isNone(id)) return HttpServerResponse.text("Invalid session id", { status: 400 })

    const session = yield* sessions.get(id.value).pipe(Effect.orDie)
    if (Option.isNone(session)) return HttpServerResponse.text("Session not found", { status: 404 })

    return HttpServerResponse.stream(
      events.subscribe(id.value).pipe(
        Stream.map((frame) => encoder.encode(`data: ${JSON.stringify(frame)}\n\n`))
      ),
      {
        contentType: "text/event-stream",
        headers: { "cache-control": "no-cache", "x-accel-buffering": "no" }
      }
    )
  }))
}))
