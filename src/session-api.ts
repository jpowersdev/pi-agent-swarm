import { createServer } from "node:http"
import { fileURLToPath } from "node:url"

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as NodeServices from "@effect/platform-node/NodeServices"

import * as Config from "effect/Config"
import * as Layer from "effect/Layer"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpApiBuilder from "effect/unstable/httpapi/HttpApiBuilder"

import * as Agent from "./Agent.js"
import * as ClusterExecutionClient from "./ClusterExecutionClient.js"
import * as PromptRuns from "./PromptRuns.js"
import * as SessionPrompts from "./SessionPrompts.js"
import * as SessionRunner from "./SessionRunner.js"
import * as SessionApi from "./SessionApi.js"
import * as SessionEvents from "./SessionEvents.js"
import * as SessionEventsRoute from "./SessionEventsRoute.js"
import * as SessionApiHandlers from "./SessionApiHandlers.js"
import * as SwarmSessionsSql from "./SwarmSessionsSql.js"

const projectRoot = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "")

const SqlLive = ClusterExecutionClient.sqlLayer

const PromptRunsLive = PromptRuns.layer.pipe(
  Layer.provide(SwarmSessionsSql.layer)
)

const RunnerLive = SessionRunner.layer(projectRoot).pipe(
  Layer.provide(SessionEvents.layer)
)

const PromptsLive = SessionPrompts.layer.pipe(
  Layer.provide([PromptRunsLive, RunnerLive])
)

const ApiLive = Layer.mergeAll(
  HttpApiBuilder.layer(SessionApi.Api),
  SessionEventsRoute.layer
).pipe(
  Layer.provide(SessionApiHandlers.layer),
  Layer.provide([SwarmSessionsSql.layer, PromptsLive, SessionEvents.layer]),
  Layer.provide([
    Agent.modelLayer,
    ClusterExecutionClient.layer,
    NodeServices.layer,
    KeyValueStore.layerSql({ table: "swarm_session_jsonl" })
  ]),
  Layer.provide(SqlLive)
)

const ServerLive = Layer.unwrap(
  Config.Int("SWARM_API_PORT").pipe(
    Config.withDefault(3400),
    Config.map((port) => HttpRouter.serve(ApiLive).pipe(
      Layer.provide(NodeHttpServer.layer(createServer, { host: "127.0.0.1", port }))
    ))
  )
)

Layer.launch(ServerLive).pipe(NodeRuntime.runMain)
