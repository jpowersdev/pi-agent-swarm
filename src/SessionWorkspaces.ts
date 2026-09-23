import * as NodeFs from "node:fs/promises"
import * as NodePath from "node:path"

import { Session } from "@jpowersdev/effect-pi"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"

import * as Process from "./Process.js"

export class Error extends Schema.TaggedError<Error>()("SessionWorkspaceError", {
  message: Schema.String
}) {}

/** Every worktree has its own branch and files; all commits share the fixture's object database. */
export const ensure = Effect.fn("SessionWorkspaces.ensure")(function* (
  fixture: string,
  directory: string,
  id: Session.Id
) {
  const path = NodePath.join(directory, id)
  const exists = yield* Effect.tryPromise({
    try: () => NodeFs.stat(path).then(() => true, (cause: unknown) => {
      if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "ENOENT") {
        return false
      }
      throw cause
    }),
    catch: (cause) => new Error({ message: String(cause) })
  })

  if (!exists) {
    yield* Effect.tryPromise({
      try: () => NodeFs.mkdir(directory, { recursive: true }),
      catch: (cause) => new Error({ message: String(cause) })
    })
    yield* Process.successful("git", ["worktree", "add", "-b", `swarm-${id}`, path, "baseline"], {
      cwd: fixture
    }).pipe(Effect.mapError((cause) => new Error({ message: cause.message })))
  }

  // Never treat an arbitrary directory as a trusted session checkout.
  const common = yield* Process.successful("git", ["rev-parse", "--git-common-dir"], {
    cwd: path
  }).pipe(Effect.mapError((cause) => new Error({ message: cause.message })))
  if (NodePath.resolve(path, common.stdout.trim()) !== NodePath.join(fixture, ".git")) {
    return yield* new Error({ message: `Session worktree ${id} does not belong to the fixture` })
  }
  return path
})
