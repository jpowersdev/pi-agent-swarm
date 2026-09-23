import * as it from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpServer from "effect/unstable/http/HttpServer"
import * as HttpApiBuilder from "effect/unstable/httpapi/HttpApiBuilder"

import * as TaskApi from "../src/TaskApi.js"
import * as TaskApiHandlers from "../src/TaskApiHandlers.js"
import * as Tasks from "../src/Tasks.js"

it.effect("creates and retrieves task drafts through the REST API", () =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(
      HttpApiBuilder.layer(TaskApi.Api).pipe(
        Layer.provide(TaskApiHandlers.layer),
        Layer.provide(Tasks.layerMemory),
        Layer.provide(HttpServer.layerServices)
      )
    )),
    ({ handler }) => Effect.promise(async () => {
      const create = await handler(new Request("http://localhost/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "Fix the test" })
      }))
      it.expect(create.status).toBe(201)
      const task: { id: string; prompt: string; state: string } = await create.json()
      it.expect(task).toMatchObject({ prompt: "Fix the test", state: "created" })

      const read = await handler(new Request(`http://localhost/tasks/${task.id}`))
      it.expect(read.status).toBe(200)
      it.expect(await read.json()).toEqual(task)

      const list = await handler(new Request("http://localhost/tasks"))
      it.expect(list.status).toBe(200)
      it.expect(await list.json()).toEqual([task])

      const missing = await handler(new Request("http://localhost/tasks/missing"))
      it.expect(missing.status).toBe(404)

      const invalid = await handler(new Request("http://localhost/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "" })
      }))
      it.expect(invalid.status).toBe(400)
    }),
    ({ dispose }) => Effect.promise(() => dispose())
  ))
