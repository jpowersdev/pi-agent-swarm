import * as it from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpServer from "effect/unstable/http/HttpServer"
import * as HttpApiBuilder from "effect/unstable/httpapi/HttpApiBuilder"

import * as SessionApi from "../src/SessionApi.js"
import * as SessionApiHandlers from "../src/SessionApiHandlers.js"
import * as SwarmSessions from "../src/SwarmSessions.js"

it.effect("lists sessions and returns Pi's authoritative JSONL without inventing a transcript", () =>
  Effect.gen(function* () {
    const backing = yield* KeyValueStore.KeyValueStore
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpApiBuilder.layer(SessionApi.Api).pipe(
        Layer.provide(SessionApiHandlers.layer),
        Layer.provide(SwarmSessions.layerMemory),
        Layer.provide(Layer.succeed(KeyValueStore.KeyValueStore, backing)),
        Layer.provide(HttpServer.layerServices)
      )
    )

    yield* Effect.acquireUseRelease(
      Effect.succeed(handler),
      (request) => Effect.gen(function* () {
        const call = (path: string, init?: RequestInit) => Effect.promise(() => request(new Request(`http://localhost${path}`, init)))
        const body = (response: Response) => Effect.promise(() => response.json())
        const text = (response: Response) => Effect.promise(() => response.text())
        const create = yield* call("/sessions", { method: "POST" })
        it.expect(create.status).toBe(201)
        const session: { id: string; createdAt: number } = yield* body(create)
        it.expect(session.id).toMatch(/^[a-f0-9-]{36}$/)

        const read = yield* call(`/sessions/${session.id}`)
        it.expect(yield* body(read)).toEqual(session)
        const list = yield* call("/sessions")
        it.expect(yield* body(list)).toEqual([session])

        const empty = yield* call(`/sessions/${session.id}/jsonl`)
        it.expect(empty.status).toBe(200)
        it.expect(yield* text(empty)).toBe("")

        const jsonl = '{"type":"session","version":3}\n'
        yield* backing.set(`effect-pi/sessions/${session.id}`, jsonl)
        const history = yield* call(`/sessions/${session.id}/jsonl`)
        it.expect(history.status).toBe(200)
        it.expect(yield* text(history)).toBe(jsonl)

        const missing = yield* call("/sessions/missing/jsonl")
        it.expect(missing.status).toBe(404)
        const invalid = yield* call("/sessions/%20/jsonl")
        it.expect(invalid.status).toBe(400)
      }),
      () => Effect.promise(() => dispose())
    )
  }).pipe(Effect.provide(KeyValueStore.layerMemory)))
