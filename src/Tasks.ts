import * as NodeCrypto from "node:crypto"

import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"

import * as Task from "./Task.js"

export class Error extends Schema.TaggedError<Error>()("TasksError", {
  operation: Schema.Literals(["create", "get", "list", "open"]),
  cause: Schema.Defect()
}) {}

export interface Interface {
  readonly create: (input: Task.Create) => Effect.Effect<Task.Record, Error>
  readonly get: (id: string) => Effect.Effect<Option.Option<Task.Record>, Error>
  readonly list: () => Effect.Effect<ReadonlyArray<Task.Record>, Error>
}

export class Service extends Context.Service<Service, Interface>()("pi-agent-swarm/Tasks") {}

export const layerMemory: Layer.Layer<Service> = Layer.effect(
  Service,
  Effect.gen(function* () {
    const records = new Map<string, Task.Record>()

    const create: Interface["create"] = Effect.fn("Tasks.Memory.create")(function* (input) {
      const createdAt = yield* Clock.currentTimeMillis
      const task: Task.Record = {
        id: NodeCrypto.randomUUID(),
        prompt: input.prompt,
        state: "created",
        createdAt,
        updatedAt: createdAt
      }
      records.set(task.id, task)
      return task
    })

    const get: Interface["get"] = Effect.fn("Tasks.Memory.get")((id) =>
      Effect.succeed(Option.fromNullishOr(records.get(id))))

    const list: Interface["list"] = Effect.fn("Tasks.Memory.list")(() =>
      Effect.succeed([...records.values()].sort((a, b) =>
        a.createdAt - b.createdAt || a.id.localeCompare(b.id)
      )))

    return Service.of({ create, get, list })
  })
)
