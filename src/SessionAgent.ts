import { ModelRuntime, Session } from "@jpowersdev/effect-pi"
import * as Crypto from "effect/Crypto"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Scope from "effect/Scope"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"

import * as Workspace from "./Workspace.js"
import * as WorkspaceTools from "./WorkspaceTools.js"

/** Open the same Pi document and Git worktree on each prompt invocation. */
export const open: (
  id: Session.Id,
  repository: string,
  executor: WorkspaceTools.TestExecutor
) => Effect.Effect<
  { readonly session: Session.Session; readonly workspace: Workspace.Workspace },
  Session.Error | Workspace.Error,
  Crypto.Crypto | FileSystem.FileSystem | Path.Path | Scope.Scope |
    KeyValueStore.KeyValueStore | ModelRuntime.ModelRuntime
> = Effect.fn("SessionAgent.open")(function* (
  id: Session.Id,
  repository: string,
  executor: WorkspaceTools.TestExecutor
) {
  const workspace = yield* Workspace.make(repository).pipe(
    Effect.mapError((cause) => cause instanceof Workspace.Error
      ? cause
      : new Workspace.Error({ operation: "load", message: String(cause) }))
  )

  // Persist tool edits before acknowledging them to Pi; an interrupted prompt
  // may not reach its final checkpoint.
  const durableWorkspace: Workspace.Workspace = {
    ...workspace,
    write: (path, content) => workspace.write(path, content).pipe(
      Effect.andThen(workspace.checkpoint(`write ${path}`)),
      Effect.asVoid
    ),
    edit: (path, oldText, newText) => workspace.edit(path, oldText, newText).pipe(
      Effect.andThen(workspace.checkpoint(`edit ${path}`)),
      Effect.asVoid
    )
  }
  const tools = WorkspaceTools.make(durableWorkspace, executor)
  const session = yield* Session.make({
    id,
    cwd: repository,
    configure: () => ({
      tools: [...tools.names],
      customTools: [...tools.definitions]
    })
  })

  return { session, workspace }
})
