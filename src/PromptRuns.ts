import * as NodeCrypto from "node:crypto"

import { Session } from "@jpowersdev/effect-pi"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import * as SqlClient from "effect/unstable/sql/SqlClient"

import * as PromptRun from "./PromptRun.js"
import * as SwarmSessions from "./SwarmSessions.js"

export class Error extends Schema.TaggedError<Error>()("PromptRunsError", {
  operation: Schema.Literals(["open", "submit", "get", "list", "start", "finish", "abort"]),
  cause: Schema.Defect()
}) {}

export class Busy extends Schema.TaggedError<Busy>()("SessionBusy", {
  sessionId: Session.Id
}) {}

export interface Interface {
  readonly submit: (id: Session.Id, text: string) => Effect.Effect<PromptRun.Record, Error | Busy>
  readonly get: (id: Session.Id, promptId: string) => Effect.Effect<Option.Option<PromptRun.Record>, Error>
  readonly list: (id: Session.Id) => Effect.Effect<ReadonlyArray<PromptRun.Record>, Error>
  readonly start: (promptId: string) => Effect.Effect<boolean, Error>
  readonly finish: (promptId: string, state: "completed" | "failed" | "aborted", commit: string | null, message: string | null) => Effect.Effect<void, Error>
  readonly abort: (promptId: string) => Effect.Effect<boolean, Error>
}

export class Service extends Context.Service<Service, Interface>()("pi-agent-swarm/PromptRuns") {}

const Row = Schema.Struct({
  id: Schema.String,
  session_id: Session.Id,
  text: Schema.String,
  state: PromptRun.State,
  created_at: Schema.Number,
  finished_at: Schema.NullOr(Schema.Number),
  final_commit: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String)
})

const decode = (operation: Error["operation"], row: unknown) =>
  Schema.decodeUnknownEffect(Row)(row).pipe(
    Effect.map((value): PromptRun.Record => ({
      id: value.id,
      sessionId: value.session_id,
      text: value.text,
      state: value.state,
      createdAt: value.created_at,
      finishedAt: value.finished_at,
      finalCommit: value.final_commit,
      error: value.error
    })),
    Effect.mapError((cause) => new Error({ operation, cause }))
  )

export const layer: Layer.Layer<Service, Error, SqlClient.SqlClient | SwarmSessions.Service> = Layer.effect(
  Service,
  Effect.gen(function* () {
    yield* SwarmSessions.Service // Foreign-key table must exist before creating prompt runs.
    const sql = yield* SqlClient.SqlClient
    yield* sql`
      CREATE TABLE IF NOT EXISTS swarm_prompt_runs (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES swarm_sessions(id),
        text TEXT NOT NULL,
        state TEXT NOT NULL,
        created_at DOUBLE PRECISION NOT NULL,
        finished_at DOUBLE PRECISION,
        final_commit TEXT,
        error TEXT
      )
    `.pipe(Effect.mapError((cause) => new Error({ operation: "open", cause })))
    yield* sql`
      CREATE UNIQUE INDEX IF NOT EXISTS swarm_prompt_runs_one_active
      ON swarm_prompt_runs(session_id) WHERE state IN ('accepted', 'running')
    `.pipe(Effect.mapError((cause) => new Error({ operation: "open", cause })))

    // Model calls are not replay-safe. No automatic retry of interrupted prompts.
    yield* sql`
      UPDATE swarm_prompt_runs SET state = 'failed',
        error = 'API worker stopped before the prompt settled',
        finished_at = ${yield* Clock.currentTimeMillis}
      WHERE state IN ('accepted', 'running')
    `.pipe(Effect.mapError((cause) => new Error({ operation: "open", cause })))

    const submit: Interface["submit"] = Effect.fn("PromptRuns.Sql.submit")(function* (sessionId, text) {
      const id = NodeCrypto.randomUUID()
      const createdAt = yield* Clock.currentTimeMillis
      const rows = yield* sql`
        INSERT INTO swarm_prompt_runs (id, session_id, text, state, created_at)
        VALUES (${id}, ${sessionId}, ${text}, 'accepted', ${createdAt})
        ON CONFLICT DO NOTHING RETURNING *
      `.pipe(Effect.mapError((cause) => new Error({ operation: "submit", cause })))
      if (rows.length === 0) return yield* new Busy({ sessionId })
      return yield* decode("submit", rows[0])
    })

    const get: Interface["get"] = Effect.fn("PromptRuns.Sql.get")(function* (sessionId, promptId) {
      const rows = yield* sql`
        SELECT * FROM swarm_prompt_runs WHERE session_id = ${sessionId} AND id = ${promptId}
      `.pipe(Effect.mapError((cause) => new Error({ operation: "get", cause })))
      if (rows.length === 0) return Option.none()
      return Option.some(yield* decode("get", rows[0]))
    })

    const list: Interface["list"] = Effect.fn("PromptRuns.Sql.list")(function* (sessionId) {
      const rows = yield* sql`
        SELECT * FROM swarm_prompt_runs WHERE session_id = ${sessionId} ORDER BY created_at, id
      `.pipe(Effect.mapError((cause) => new Error({ operation: "list", cause })))
      return yield* Effect.forEach(rows, (row) => decode("list", row))
    })

    const start: Interface["start"] = Effect.fn("PromptRuns.Sql.start")(function* (promptId) {
      const rows = yield* sql`
        UPDATE swarm_prompt_runs SET state = 'running' WHERE id = ${promptId} AND state = 'accepted' RETURNING id
      `.pipe(Effect.mapError((cause) => new Error({ operation: "start", cause })))
      return rows.length !== 0
    })

    const finish: Interface["finish"] = Effect.fn("PromptRuns.Sql.finish")(function* (promptId, state, commit, message) {
      const finishedAt = yield* Clock.currentTimeMillis
      yield* sql`
        UPDATE swarm_prompt_runs SET state = ${state}, finished_at = ${finishedAt},
          final_commit = ${commit}, error = ${message}
        WHERE id = ${promptId} AND state IN ('accepted', 'running')
      `.pipe(Effect.mapError((cause) => new Error({ operation: "finish", cause })))
    })

    const abort: Interface["abort"] = Effect.fn("PromptRuns.Sql.abort")(function* (promptId) {
      const finishedAt = yield* Clock.currentTimeMillis
      const rows = yield* sql`
        UPDATE swarm_prompt_runs SET state = 'aborted', finished_at = ${finishedAt}
        WHERE id = ${promptId} AND state IN ('accepted', 'running') RETURNING id
      `.pipe(Effect.mapError((cause) => new Error({ operation: "abort", cause })))
      return rows.length !== 0
    })

    return Service.of({ submit, get, list, start, finish, abort })
  })
)
