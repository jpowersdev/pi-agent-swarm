import * as it from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpServer from "effect/unstable/http/HttpServer"
import * as HttpApiBuilder from "effect/unstable/httpapi/HttpApiBuilder"

import * as PromptRun from "../src/PromptRun.js"
import * as SessionPrompts from "../src/SessionPrompts.js"
import * as SessionApi from "../src/SessionApi.js"
import * as SessionApiHandlers from "../src/SessionApiHandlers.js"
import * as SwarmSessions from "../src/SwarmSessions.js"

it.effect("lists sessions and returns Pi's authoritative JSONL without inventing a transcript", () =>
  Effect.gen(function* () {
    const backing = yield* KeyValueStore.KeyValueStore
    const promptRecords = new Map<string, PromptRun.Record>()
    const prompts: SessionPrompts.Interface = {
      submit: (sessionId, text) => Effect.sync(() => {
        const record: PromptRun.Record = {
          id: `prompt-${promptRecords.size + 1}`,
          sessionId,
          text,
          state: "accepted",
          createdAt: 0,
          finishedAt: null,
          finalCommit: null,
          error: null
        }
        promptRecords.set(record.id, record)
        return record
      }),
      get: (sessionId, promptId) => Effect.succeed(Option.fromNullishOr(
        [...promptRecords.values()].find((record) => record.sessionId === sessionId && record.id === promptId)
      )),
      list: (sessionId) => Effect.succeed(
        [...promptRecords.values()].filter((record) => record.sessionId === sessionId)
      ),
      abort: (sessionId, promptId) => Effect.sync(() => {
        const record = promptRecords.get(promptId)
        if (record === undefined || record.sessionId !== sessionId) return Option.none()
        const aborted: PromptRun.Record = { ...record, state: "aborted" }
        promptRecords.set(promptId, aborted)
        return Option.some(aborted)
      })
    }
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpApiBuilder.layer(SessionApi.Api).pipe(
        Layer.provide(SessionApiHandlers.layer),
        Layer.provide([SwarmSessions.layerMemory, Layer.succeed(SessionPrompts.Service, prompts)]),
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

        const submitted = yield* call(`/sessions/${session.id}/prompts`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: "Fix the test" })
        })
        it.expect(submitted.status).toBe(202)
        const prompt: PromptRun.Record = yield* body(submitted)
        it.expect(prompt).toMatchObject({ text: "Fix the test", state: "accepted" })
        const promptList = yield* call(`/sessions/${session.id}/prompts`)
        it.expect(yield* body(promptList)).toEqual([prompt])
        const stopped = yield* call(`/sessions/${session.id}/prompts/${prompt.id}/abort`, {
          method: "POST"
        })
        it.expect((yield* body(stopped)).state).toBe("aborted")

        const empty = yield* call(`/sessions/${session.id}/jsonl`)
        it.expect(empty.status).toBe(200)
        it.expect(yield* text(empty)).toBe("")

        const jsonl = `${JSON.stringify({
          type: "session", version: 3, id: session.id,
          timestamp: "2026-01-01T00:00:00.000Z", cwd: "/workspace"
        })}\n${JSON.stringify({
          type: "message", id: "user-1", parentId: null, timestamp: "2026-01-01T00:00:01.000Z",
          message: { role: "user", content: [{ type: "text", text: "Hello" }], timestamp: 1 }
        })}\n`
        yield* backing.set(`effect-pi/sessions/${session.id}`, jsonl)
        const history = yield* call(`/sessions/${session.id}/jsonl`)
        it.expect(history.status).toBe(200)
        it.expect(yield* text(history)).toBe(jsonl)
        const projected = yield* call(`/sessions/${session.id}/history`)
        it.expect(projected.status).toBe(200)
        it.expect(yield* body(projected)).toMatchObject([{
          id: "user-1", role: "user", text: "Hello"
        }])

        const missing = yield* call("/sessions/missing/jsonl")
        it.expect(missing.status).toBe(404)
        const invalid = yield* call("/sessions/%20/jsonl")
        it.expect(invalid.status).toBe(400)
      }),
      () => Effect.promise(() => dispose())
    )
  }).pipe(Effect.provide(KeyValueStore.layerMemory)))
