import { Session } from "@jpowersdev/effect-pi"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Scope from "effect/Scope"

import * as PromptRun from "./PromptRun.js"
import * as PromptRuns from "./PromptRuns.js"
import * as SessionRunner from "./SessionRunner.js"

export interface Interface {
  readonly submit: (id: Session.Id, text: string) => Effect.Effect<PromptRun.Record, PromptRuns.Error | PromptRuns.Busy>
  readonly get: PromptRuns.Interface["get"]
  readonly list: PromptRuns.Interface["list"]
  readonly abort: (id: Session.Id, promptId: string) => Effect.Effect<Option.Option<PromptRun.Record>, PromptRuns.Error>
}

export class Service extends Context.Service<Service, Interface>()("pi-agent-swarm/SessionPrompts") {}

export const layer: Layer.Layer<Service, never, PromptRuns.Service | SessionRunner.Service> = Layer.effect(
  Service,
  Effect.gen(function* () {
    const runs = yield* PromptRuns.Service
    const runner = yield* SessionRunner.Service
    const scope = yield* Scope.Scope
    const active = new Map<string, Fiber.Fiber<void, never>>()

    const submit: Interface["submit"] = Effect.fn("SessionPrompts.submit")((id, text) =>
      Effect.uninterruptible(Effect.gen(function* () {
        const run = yield* runs.submit(id, text)
        const worker = Effect.gen(function* () {
          if (!(yield* runs.start(run.id))) return
          const commit = yield* runner.run(id, text)
          yield* runs.finish(run.id, "completed", commit, null)
        }).pipe(
          Effect.catch((cause) => runs.finish(
            run.id,
            "failed",
            null,
            cause instanceof globalThis.Error ? cause.message : String(cause)
          ).pipe(Effect.orDie)),
          Effect.onInterrupt(() => runs.finish(run.id, "failed", null, "Worker interrupted").pipe(Effect.orDie)),
          Effect.ensuring(Effect.sync(() => { active.delete(run.id) }))
        )
        const fiber = yield* Effect.forkIn(Effect.interruptible(worker), scope)
        active.set(run.id, fiber)
        return run
      })))

    const abort: Interface["abort"] = Effect.fn("SessionPrompts.abort")(function* (id, promptId) {
      const found = yield* runs.get(id, promptId)
      if (Option.isNone(found)) return Option.none()
      if (yield* runs.abort(promptId)) {
        const running = active.get(promptId)
        if (running !== undefined) yield* Fiber.interrupt(running)
      }
      return yield* runs.get(id, promptId)
    })

    return Service.of({ submit, get: runs.get, list: runs.list, abort })
  })
)
