import { createServer } from "node:http"

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as PgClient from "@effect/sql-pg/PgClient"

import * as Config from "effect/Config"
import * as Layer from "effect/Layer"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpApiBuilder from "effect/unstable/httpapi/HttpApiBuilder"

import * as TaskApi from "./TaskApi.js"
import * as TaskApiHandlers from "./TaskApiHandlers.js"
import * as TasksSql from "./TasksSql.js"

const SqlLive = PgClient.layerConfig(
  Config.Int("SWARM_POSTGRES_PORT").pipe(
    Config.withDefault(55433),
    Config.map((port) => ({
      host: "127.0.0.1",
      port,
      database: "postgres",
      username: "postgres",
      maxConnections: 10
    }))
  )
)

const ApiLive = HttpApiBuilder.layer(TaskApi.Api).pipe(
  Layer.provide(TaskApiHandlers.layer),
  Layer.provide(TasksSql.layer),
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
