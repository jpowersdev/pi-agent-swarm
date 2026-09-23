import * as Effect from "effect/Effect"
import { HttpApiBuilder } from "effect/unstable/httpapi"
import * as Option from "effect/Option"

import * as TaskApi from "./TaskApi.js"
import * as Tasks from "./Tasks.js"

export const layer = HttpApiBuilder.group(
  TaskApi.Api,
  "tasks",
  Effect.fn("TaskApi.handlers")(function* (handlers) {
    const tasks = yield* Tasks.Service

    return handlers.handleAll({
      list: () => tasks.list().pipe(Effect.orDie),
      create: ({ payload }) => tasks.create(payload).pipe(Effect.orDie),
      get: Effect.fn("TaskApi.get")(function* ({ params }) {
        const task = yield* tasks.get(params.id).pipe(Effect.orDie)
        if (Option.isNone(task)) return yield* new TaskApi.NotFound({ id: params.id })
        return task.value
      })
    })
  })
)
