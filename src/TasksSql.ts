import * as NodeCrypto from "node:crypto"

import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import * as SqlClient from "effect/unstable/sql/SqlClient"

import * as Task from "./Task.js"
import * as Tasks from "./Tasks.js"

const Row = Schema.Struct({
  id: Schema.String,
  prompt: Schema.String,
  state: Task.State,
  created_at: Schema.Number,
  updated_at: Schema.Number
})

const decode = (operation: Tasks.Error["operation"], row: unknown) =>
  Schema.decodeUnknownEffect(Row)(row).pipe(
    Effect.map((value): Task.Record => ({
      id: value.id,
      prompt: value.prompt,
      state: value.state,
      createdAt: value.created_at,
      updatedAt: value.updated_at
    })),
    Effect.mapError((cause) => new Tasks.Error({ operation, cause }))
  )

export const layer: Layer.Layer<Tasks.Service, Tasks.Error, SqlClient.SqlClient> = Layer.effect(
  Tasks.Service,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    yield* sql`
      CREATE TABLE IF NOT EXISTS swarm_tasks (
        id TEXT PRIMARY KEY,
        prompt TEXT NOT NULL,
        state TEXT NOT NULL,
        created_at DOUBLE PRECISION NOT NULL,
        updated_at DOUBLE PRECISION NOT NULL
      )
    `.pipe(Effect.mapError((cause) => new Tasks.Error({ operation: "open", cause })))

    const create: Tasks.Interface["create"] = Effect.fn("Tasks.Sql.create")(function* (input) {
      const id = NodeCrypto.randomUUID()
      const createdAt = yield* Clock.currentTimeMillis
      const rows = yield* sql`
        INSERT INTO swarm_tasks (id, prompt, state, created_at, updated_at)
        VALUES (${id}, ${input.prompt}, 'created', ${createdAt}, ${createdAt})
        RETURNING *
      `.pipe(Effect.mapError((cause) => new Tasks.Error({ operation: "create", cause })))
      return yield* decode("create", rows[0])
    })

    const get: Tasks.Interface["get"] = Effect.fn("Tasks.Sql.get")(function* (id) {
      const rows = yield* sql`SELECT * FROM swarm_tasks WHERE id = ${id}`.pipe(
        Effect.mapError((cause) => new Tasks.Error({ operation: "get", cause }))
      )
      if (rows.length === 0) return Option.none()
      return Option.some(yield* decode("get", rows[0]))
    })

    const list: Tasks.Interface["list"] = Effect.fn("Tasks.Sql.list")(function* () {
      const rows = yield* sql`SELECT * FROM swarm_tasks ORDER BY created_at, id`.pipe(
        Effect.mapError((cause) => new Tasks.Error({ operation: "list", cause }))
      )
      return yield* Effect.forEach(rows, (row) => decode("list", row))
    })

    return Tasks.Service.of({ create, get, list })
  })
)
