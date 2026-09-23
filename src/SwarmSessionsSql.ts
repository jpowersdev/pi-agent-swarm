import * as NodeCrypto from "node:crypto"

import { Session } from "@jpowersdev/effect-pi"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"
import * as SqlClient from "effect/unstable/sql/SqlClient"

import * as SwarmSession from "./SwarmSession.js"
import * as SwarmSessions from "./SwarmSessions.js"

const Row = Schema.Struct({
  id: Session.Id,
  created_at: Schema.Number
})

const decode = (operation: SwarmSessions.Error["operation"], row: unknown) =>
  Schema.decodeUnknownEffect(Row)(row).pipe(
    Effect.map((value): SwarmSession.Record => ({
      id: value.id,
      createdAt: value.created_at
    })),
    Effect.mapError((cause) => new SwarmSessions.Error({ operation, cause }))
  )

export const layer: Layer.Layer<
  SwarmSessions.Service,
  SwarmSessions.Error,
  SqlClient.SqlClient | KeyValueStore.KeyValueStore
> = Layer.effect(
  SwarmSessions.Service,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // effect-pi uses the same store and prefix to load and save Pi's JSONL.
    const documents = KeyValueStore.prefix(yield* KeyValueStore.KeyValueStore, "effect-pi/sessions/")

    yield* sql`
      CREATE TABLE IF NOT EXISTS swarm_sessions (
        id TEXT PRIMARY KEY,
        created_at DOUBLE PRECISION NOT NULL
      )
    `.pipe(Effect.mapError((cause) => new SwarmSessions.Error({ operation: "open", cause })))

    const create: SwarmSessions.Interface["create"] = Effect.fn("SwarmSessions.Sql.create")(function* () {
      const id = Session.Id.make(NodeCrypto.randomUUID())
      const createdAt = yield* Clock.currentTimeMillis
      const rows = yield* sql`
        INSERT INTO swarm_sessions (id, created_at) VALUES (${id}, ${createdAt}) RETURNING *
      `.pipe(Effect.mapError((cause) => new SwarmSessions.Error({ operation: "create", cause })))
      return yield* decode("create", rows[0])
    })

    const get: SwarmSessions.Interface["get"] = Effect.fn("SwarmSessions.Sql.get")(function* (id) {
      const rows = yield* sql`SELECT * FROM swarm_sessions WHERE id = ${id}`.pipe(
        Effect.mapError((cause) => new SwarmSessions.Error({ operation: "get", cause }))
      )
      if (rows.length === 0) return Option.none()
      return Option.some(yield* decode("get", rows[0]))
    })

    const list: SwarmSessions.Interface["list"] = Effect.fn("SwarmSessions.Sql.list")(function* () {
      const rows = yield* sql`SELECT * FROM swarm_sessions ORDER BY created_at, id`.pipe(
        Effect.mapError((cause) => new SwarmSessions.Error({ operation: "list", cause }))
      )
      return yield* Effect.forEach(rows, (row) => decode("list", row))
    })

    const jsonl: SwarmSessions.Interface["jsonl"] = Effect.fn("SwarmSessions.Sql.jsonl")((id) =>
      documents.get(id).pipe(
        Effect.map((value) => value ?? ""),
        Effect.mapError((cause) => new SwarmSessions.Error({ operation: "jsonl", cause }))
      ))

    return SwarmSessions.Service.of({ create, get, list, jsonl })
  })
)
