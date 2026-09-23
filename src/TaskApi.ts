import * as Schema from "effect/Schema"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/unstable/httpapi"

import * as Task from "./Task.js"

export class NotFound extends Schema.TaggedError<NotFound>()("TaskNotFound", {
  id: Schema.String
}) {}

export class Api extends HttpApi.make("swarm")
  .add(HttpApiGroup.make("tasks")
    .add(
      HttpApiEndpoint.get("list", "/", { success: Schema.Array(Task.Record) }),
      HttpApiEndpoint.get("get", "/:id", {
        params: { id: Schema.String },
        success: Task.Record,
        error: NotFound.pipe(HttpApiSchema.status(404))
      }),
      HttpApiEndpoint.post("create", "/", {
        payload: Task.Create,
        success: Task.Record.pipe(HttpApiSchema.status(201))
      })
    )
    .prefix("/tasks"))
{}
