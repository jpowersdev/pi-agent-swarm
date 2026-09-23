import * as it from "@effect/vitest"
import { Session } from "@jpowersdev/effect-pi"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"

import * as PromptRun from "../src/PromptRun.js"
import * as PromptRuns from "../src/PromptRuns.js"
import * as SessionPrompts from "../src/SessionPrompts.js"
import * as SessionRunner from "../src/SessionRunner.js"

it.effect("accepts a prompt independently of the caller and waits for cancellation", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>()
    const interrupted = yield* Deferred.make<void>()
    const id = Session.Id.make("test-session")
    const records = new Map<string, PromptRun.Record>()

    const runs: PromptRuns.Interface = {
      submit: (sessionId, text) => Effect.sync(() => {
        const run: PromptRun.Record = {
          id: "run-1", sessionId, text, state: "accepted", createdAt: 0,
          finishedAt: null, finalCommit: null, error: null
        }
        records.set(run.id, run)
        return run
      }),
      get: (sessionId, promptId) => Effect.succeed(Option.fromNullishOr(
        [...records.values()].find((record) => record.id === promptId && record.sessionId === sessionId)
      )),
      list: (sessionId) => Effect.succeed([...records.values()].filter((record) => record.sessionId === sessionId)),
      start: (promptId) => Effect.sync(() => {
        const record = records.get(promptId)
        if (record === undefined || record.state !== "accepted") return false
        records.set(promptId, { ...record, state: "running" })
        return true
      }),
      finish: (promptId, state, finalCommit, error) => Effect.sync(() => {
        const record = records.get(promptId)
        if (record !== undefined && (record.state === "accepted" || record.state === "running")) {
          records.set(promptId, { ...record, state, finalCommit, error })
        }
      }),
      abort: (promptId) => Effect.sync(() => {
        const record = records.get(promptId)
        if (record === undefined || record.state !== "running") return false
        records.set(promptId, { ...record, state: "aborted" })
        return true
      })
    }

    const runner: SessionRunner.Interface = {
      run: () => Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined))
      )
    }

    const program = Effect.gen(function* () {
      const prompts = yield* SessionPrompts.Service
      const accepted = yield* prompts.submit(id, "Fix the test")
      it.expect(accepted.state).toBe("accepted")
      yield* Deferred.await(started)
      const aborted = yield* prompts.abort(id, accepted.id)
      it.expect(Option.isSome(aborted) && aborted.value.state).toBe("aborted")
      yield* Deferred.await(interrupted)
      const final = yield* prompts.get(id, accepted.id)
      it.expect(Option.isSome(final) && final.value.state).toBe("aborted")
    })

    yield* program.pipe(Effect.provide(SessionPrompts.layer.pipe(Layer.provide([
      Layer.succeed(PromptRuns.Service, runs),
      Layer.succeed(SessionRunner.Service, runner)
    ]))))
  }))
