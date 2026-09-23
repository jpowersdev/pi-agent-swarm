import * as NodeCrypto from "node:crypto"

import { Session } from "@jpowersdev/effect-pi"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"

import * as SwarmSession from "./SwarmSession.js"

export class Error extends Schema.TaggedError<Error>()("SwarmSessionsError", {
  operation: Schema.Literals(["create", "get", "list", "jsonl", "open"]),
  cause: Schema.Defect()
}) {}

export interface Interface {
  readonly create: () => Effect.Effect<SwarmSession.Record, Error>
  readonly get: (id: Session.Id) => Effect.Effect<Option.Option<SwarmSession.Record>, Error>
  readonly list: () => Effect.Effect<ReadonlyArray<SwarmSession.Record>, Error>
  /** The exact Pi JSONL document; empty until Pi creates the conversation. */
  readonly jsonl: (id: Session.Id) => Effect.Effect<string, Error>
}

export class Service extends Context.Service<Service, Interface>()("pi-agent-swarm/SwarmSessions") {}

/** Only used in API tests. Production uses SQL for both metadata and Pi documents. */
export const layerMemory: Layer.Layer<Service, never, KeyValueStore.KeyValueStore> = Layer.effect(
  Service,
  Effect.gen(function* () {
    const backing = yield* KeyValueStore.KeyValueStore
    const documents = KeyValueStore.prefix(backing, "effect-pi/sessions/")
    const records = new Map<Session.Id, SwarmSession.Record>()

    const create: Interface["create"] = Effect.fn("SwarmSessions.Memory.create")(function* () {
      const record: SwarmSession.Record = {
        id: Session.Id.make(NodeCrypto.randomUUID()),
        createdAt: yield* Clock.currentTimeMillis
      }
      records.set(record.id, record)
      return record
    })

    const get: Interface["get"] = Effect.fn("SwarmSessions.Memory.get")((id) =>
      Effect.succeed(Option.fromNullishOr(records.get(id))))

    const list: Interface["list"] = Effect.fn("SwarmSessions.Memory.list")(() =>
      Effect.succeed([...records.values()].sort((a, b) =>
        a.createdAt - b.createdAt || a.id.localeCompare(b.id)
      )))

    const jsonl: Interface["jsonl"] = Effect.fn("SwarmSessions.Memory.jsonl")((id) =>
      documents.get(id).pipe(
        Effect.map((value) => value ?? ""),
        Effect.mapError((cause) => new Error({ operation: "jsonl", cause }))
      ))

    return Service.of({ create, get, list, jsonl })
  })
)
