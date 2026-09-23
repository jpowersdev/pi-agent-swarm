import { createServer } from "node:http"

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as PgClient from "@effect/sql-pg/PgClient"

import * as Config from "effect/Config"
import * as Layer from "effect/Layer"
import * as KeyValueStore from "effect/unstable/persistence/KeyValueStore"
import * as HttpRouter from "effect/unstable/http/HttpRouter"
import * as HttpApiBuilder from "effect/unstable/httpapi/HttpApiBuilder"

import * as SessionApi from "./SessionApi.js"
import * as SessionApiHandlers from "./SessionApiHandlers.js"
import * as SwarmSessionsSql from "./SwarmSessionsSql.js"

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

const ApiLive = HttpApiBuilder.layer(SessionApi.Api).pipe(
  Layer.provide(SessionApiHandlers.layer),
  Layer.provide(SwarmSessionsSql.layer),
  Layer.provide(KeyValueStore.layerSql({ table: "swarm_session_jsonl" })),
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
