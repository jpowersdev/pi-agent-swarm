import { Effect, Option, Queue, Schedule, Schema, Stream } from 'effect'
import { Subscription } from 'foldkit'

import * as Session from './domain/session'
import { Message } from './message'
import { Model } from './model'

const WireFrame = Schema.fromJsonString(Session.Frame)

const watchSession = (sessionId: string): Stream.Stream<Message> =>
  Stream.callback<Message>(queue =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const source = new EventSource(`/api/sessions/${sessionId}/events`)
        const onOpen = () =>
          Queue.offerUnsafe(
            queue,
            Message.ConnectedSessionEvents({ sessionId }),
          )
        const onError = () =>
          Queue.offerUnsafe(
            queue,
            Message.FailedWatchSessionEvents({ sessionId }),
          )
        const onMessage = (event: MessageEvent<string>) => {
          const decoded = Schema.decodeUnknownOption(WireFrame)(event.data)
          if (Option.isSome(decoded)) {
            Queue.offerUnsafe(
              queue,
              Message.ReceivedSessionFrame({ sessionId, frame: decoded.value }),
            )
          }
        }
        source.addEventListener('open', onOpen)
        source.addEventListener('error', onError)
        source.addEventListener('message', onMessage)
        return { source, onOpen, onError, onMessage }
      }),
      ({ source, onOpen, onError, onMessage }) =>
        Effect.sync(() => {
          source.removeEventListener('open', onOpen)
          source.removeEventListener('error', onError)
          source.removeEventListener('message', onMessage)
          source.close()
        }),
    ).pipe(Effect.flatMap(() => Effect.never)),
  )

export const subscriptions = Subscription.make<Model, Message>()(entry => ({
  sessionEvents: entry(
    { maybeSessionId: Schema.Option(Schema.String) },
    {
      modelToDependencies: model => ({
        maybeSessionId:
          model.route._tag === 'Conversation'
            ? Option.some(model.route.sessionId)
            : Option.none(),
      }),
      dependenciesToStream: ({ maybeSessionId }) =>
        Option.match(maybeSessionId, {
          onNone: () => Stream.empty,
          onSome: watchSession,
        }),
    },
  ),
  promptStatus: entry(
    { maybeSessionId: Schema.Option(Schema.String) },
    {
      modelToDependencies: model => ({
        maybeSessionId:
          model.route._tag === 'Conversation' &&
          Option.isSome(model.maybeActiveRun)
            ? Option.some(model.route.sessionId)
            : Option.none(),
      }),
      dependenciesToStream: ({ maybeSessionId }) =>
        Option.match(maybeSessionId, {
          onNone: () => Stream.empty,
          onSome: sessionId =>
            Stream.fromSchedule(Schedule.spaced('2 seconds')).pipe(
              Stream.map(() => Message.TickedPromptRun({ sessionId })),
            ),
        }),
    },
  ),
}))
