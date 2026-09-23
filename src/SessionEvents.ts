import { Session } from "@jpowersdev/effect-pi"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as PubSub from "effect/PubSub"
import * as Stream from "effect/Stream"

interface Frame {
  readonly sessionId: Session.Id
  readonly event: Session.StatusEvent | Session.MessagePart | Session.ToolStartedEvent | Session.ToolFinishedEvent
}

export interface Interface {
  readonly publish: (sessionId: Session.Id, event: Frame["event"]) => Effect.Effect<void>
  readonly subscribe: (sessionId: Session.Id) => Stream.Stream<Frame["event"]>
}

export class Service extends Context.Service<Service, Interface>()("pi-agent-swarm/SessionEvents") {}

/** Best-effort live frames only. Pi's SQL-backed JSONL is the durable conversation. */
export const layer: Layer.Layer<Service> = Layer.effect(
  Service,
  Effect.gen(function* () {
    const bus = yield* Effect.acquireRelease(PubSub.sliding<Frame>(1024), PubSub.shutdown)
    return Service.of({
      publish: (sessionId, event) => PubSub.publish(bus, { sessionId, event }).pipe(Effect.asVoid),
      subscribe: (sessionId) => Stream.fromPubSub(bus).pipe(
        Stream.filter((frame) => frame.sessionId === sessionId),
        Stream.map((frame) => frame.event)
      )
    })
  })
)
