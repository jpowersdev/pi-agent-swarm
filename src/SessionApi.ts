import { Session } from "@jpowersdev/effect-pi"
import * as Schema from "effect/Schema"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/unstable/httpapi"

import * as SwarmSession from "./SwarmSession.js"

export class NotFound extends Schema.TaggedError<NotFound>()("SessionNotFound", {
  id: Session.Id
}) {}

export class Api extends HttpApi.make("swarm")
  .add(HttpApiGroup.make("sessions")
    .add(
      HttpApiEndpoint.get("list", "/", { success: Schema.Array(SwarmSession.Record) }),
      HttpApiEndpoint.get("get", "/:id", {
        params: { id: Session.Id },
        success: SwarmSession.Record,
        error: NotFound.pipe(HttpApiSchema.status(404))
      }),
      HttpApiEndpoint.get("jsonl", "/:id/jsonl", {
        params: { id: Session.Id },
        success: Schema.String.pipe(HttpApiSchema.asText({ contentType: "application/x-ndjson" })),
        error: NotFound.pipe(HttpApiSchema.status(404))
      }),
      HttpApiEndpoint.post("create", "/", {
        success: SwarmSession.Record.pipe(HttpApiSchema.status(201))
      })
    )
    .prefix("/sessions"))
{}
