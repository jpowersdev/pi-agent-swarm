import * as NodePath from "node:path"

import * as it from "@effect/vitest"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { Session } from "@jpowersdev/effect-pi"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"

import * as Process from "../src/Process.js"
import * as SessionWorkspaces from "../src/SessionWorkspaces.js"
import * as Workspace from "../src/Workspace.js"

it.effect("isolates two conversations while sharing commits with the execution repository", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "swarm-session-worktrees-" })
    const fixture = NodePath.join(root, "fixture")
    const sessions = NodePath.join(root, "sessions")
    yield* fs.makeDirectory(fixture)
    yield* Process.successful("git", ["init", "-b", "main"], { cwd: fixture })
    yield* fs.writeFileString(NodePath.join(fixture, "value.js"), "export const value = 1\n")
    yield* Process.successful("git", ["add", "."], { cwd: fixture })
    yield* Process.successful("git", [
      "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-m", "base"
    ], { cwd: fixture })
    yield* Process.successful("git", ["tag", "baseline"], { cwd: fixture })

    const a = Session.Id.make("session-a")
    const b = Session.Id.make("session-b")
    const pathA = yield* SessionWorkspaces.ensure(fixture, sessions, a)
    const pathB = yield* SessionWorkspaces.ensure(fixture, sessions, b)
    const workspaceA = yield* Workspace.make(pathA)
    const workspaceB = yield* Workspace.make(pathB)
    yield* workspaceA.edit("value.js", "value = 1", "value = 2")
    const checkpoint = yield* workspaceA.checkpoint("edit")

    it.expect(yield* fs.readFileString(NodePath.join(pathA, "value.js"))).toContain("value = 2")
    it.expect(yield* workspaceB.read("value.js")).toContain("value = 1")
    it.expect(yield* fs.readFileString(NodePath.join(fixture, "value.js"))).toContain("value = 1")
    it.expect(yield* SessionWorkspaces.ensure(fixture, sessions, a)).toBe(pathA)
    const shared = yield* Process.successful("git", ["cat-file", "-t", checkpoint.commit], { cwd: fixture })
    it.expect(shared.stdout.trim()).toBe("commit")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
