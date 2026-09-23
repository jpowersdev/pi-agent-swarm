import * as NodePath from "node:path"

import { ModelRuntime, Session } from "@jpowersdev/effect-pi"
import * as Context from "effect/Context"
import * as Crypto from "effect/Crypto"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"

import * as Executions from "./Executions.js"
import * as SessionAgent from "./SessionAgent.js"
import * as SessionEvents from "./SessionEvents.js"
import * as SessionWorkspaces from "./SessionWorkspaces.js"
import * as WorkspaceTools from "./WorkspaceTools.js"

export class Error extends Schema.TaggedError<Error>()("SessionRunnerError", {
  message: Schema.String
}) {}

export interface Interface {
  readonly run: (id: Session.Id, text: string) => Effect.Effect<string, Error>
}

export class Service extends Context.Service<Service, Interface>()("pi-agent-swarm/SessionRunner") {}

/** Prompt-scoped Pi ownership. The next invocation reopens the authoritative JSONL. */
export const layer = (projectRoot: string): Layer.Layer<
  Service,
  never,
  Executions.Service | SessionEvents.Service | ModelRuntime.ModelRuntime |
    FileSystem.FileSystem | Path.Path | Crypto.Crypto | KeyValueStore.KeyValueStore
> => Layer.effect(
  Service,
  Effect.gen(function* () {
    const executions = yield* Executions.Service
    const events = yield* SessionEvents.Service
    const dependencies = yield* Effect.context<
      ModelRuntime.ModelRuntime | FileSystem.FileSystem | Path.Path | Crypto.Crypto | KeyValueStore.KeyValueStore
    >()
    const fixture = NodePath.join(projectRoot, ".data/fixture")
    const directory = NodePath.join(projectRoot, ".data/sessions")
    const executor = WorkspaceTools.clusterTestExecutor(executions)

    const run: Interface["run"] = Effect.fn("SessionRunner.run")((id, text) =>
      Effect.gen(function* () {
        const repository = yield* SessionWorkspaces.ensure(fixture, directory, id)
        const { session, workspace } = yield* SessionAgent.open(id, repository, executor)
        yield* session.events.pipe(
          Stream.flatMap((event): Stream.Stream<
            Parameters<SessionEvents.Interface["publish"]>[1], Session.Error
          > => event._tag === "AssistantMessage"
            ? event.stream
            : Stream.fromIterable<Parameters<SessionEvents.Interface["publish"]>[1]>([event])),
          Stream.runForEach((event) => events.publish(id, event)),
          Effect.catch((cause) => Effect.logWarning("Session event collector stopped", cause)),
          Effect.forkScoped({ startImmediately: true })
        )
        yield* session.prompt(text).pipe(Effect.timeout("5 minutes"))
        return (yield* workspace.checkpoint("prompt complete")).commit
      }).pipe(
        Effect.scoped,
        Effect.provide(dependencies),
        Effect.mapError((cause) => new Error({
          message: cause instanceof globalThis.Error ? cause.message : String(cause)
        }))
      ))

    return Service.of({ run })
  })
)
