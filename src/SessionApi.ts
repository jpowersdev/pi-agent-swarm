import { Session } from "@jpowersdev/effect-pi"
import * as Schema from "effect/Schema"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/unstable/httpapi"

import * as ConversationHistory from "./ConversationHistory.js"
import * as PromptRun from "./PromptRun.js"
import * as PromptRuns from "./PromptRuns.js"
import * as SwarmSession from "./SwarmSession.js"

export class NotFound extends Schema.TaggedError<NotFound>()("SessionNotFound", {
  id: Session.Id
}) {}

export class PromptNotFound extends Schema.TaggedError<PromptNotFound>()("PromptNotFound", {
  promptId: Schema.String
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
      HttpApiEndpoint.get("history", "/:id/history", {
        params: { id: Session.Id },
        success: Schema.Array(ConversationHistory.Entry),
        error: NotFound.pipe(HttpApiSchema.status(404))
      }),
      HttpApiEndpoint.post("create", "/", {
        success: SwarmSession.Record.pipe(HttpApiSchema.status(201))
      }),
      HttpApiEndpoint.post("submit", "/:id/prompts", {
        params: { id: Session.Id },
        payload: PromptRun.Submit,
        success: PromptRun.Record.pipe(HttpApiSchema.status(202)),
        error: [NotFound.pipe(HttpApiSchema.status(404)), PromptRuns.Busy.pipe(HttpApiSchema.status(409))]
      }),
      HttpApiEndpoint.get("listPrompts", "/:id/prompts", {
        params: { id: Session.Id },
        success: Schema.Array(PromptRun.Record),
        error: NotFound.pipe(HttpApiSchema.status(404))
      }),
      HttpApiEndpoint.get("getPrompt", "/:id/prompts/:promptId", {
        params: { id: Session.Id, promptId: Schema.String },
        success: PromptRun.Record,
        error: [NotFound.pipe(HttpApiSchema.status(404)), PromptNotFound.pipe(HttpApiSchema.status(404))]
      }),
      HttpApiEndpoint.post("abortPrompt", "/:id/prompts/:promptId/abort", {
        params: { id: Session.Id, promptId: Schema.String },
        success: PromptRun.Record,
        error: [NotFound.pipe(HttpApiSchema.status(404)), PromptNotFound.pipe(HttpApiSchema.status(404))]
      })
    )
    .prefix("/sessions"))
{}
