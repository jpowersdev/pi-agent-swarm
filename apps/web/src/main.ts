import { Array, Option } from 'effect'
import { AsyncData, Runtime, type Update } from 'foldkit'
import { UrlRequest } from 'foldkit/navigation'
import { modifyFields } from 'foldkit/struct'
import { Url, toString as urlToString } from 'foldkit/url'

import * as Command from './command'
import * as Session from './domain/session'
import { Message } from './message'
import { HistoryData, LiveEntry, Model, SessionsData } from './model'
import { conversationRouter, urlToAppRoute } from './route'
import { loadConversation, receiveFrame } from './update/index'
import { view } from './view'

export { Message, Model, view }

const isSelected = (model: Model, sessionId: string): boolean =>
  model.route._tag === 'Conversation' && model.route.sessionId === sessionId

// INIT

export const init: Runtime.RoutingApplicationInit<Model, Message> = (
  url: Url,
) => {
  const route = urlToAppRoute(url)
  const model: Model = {
    route,
    sessions: SessionsData.Loading(),
    history:
      route._tag === 'Conversation'
        ? HistoryData.Loading()
        : HistoryData.Idle(),
    maybeActiveRun: Option.none(),
    maybeLastRun: Option.none(),
    live: [],
    draft: '',
    isCreatingSession: false,
    maybeSubmitting: Option.none(),
    maybeError: Option.none(),
  }
  return route._tag === 'Conversation'
    ? {
        model,
        commands: [
          Command.FetchSessions(),
          ...loadConversation(route.sessionId),
        ],
      }
    : { model, commands: [Command.FetchSessions()] }
}

// UPDATE

type UpdateReturn = Update.Return<Model, Message>

const changedUrl = (model: Model, url: Url): UpdateReturn => {
  const route = urlToAppRoute(url)
  const nextModel = modifyFields(model, {
    route: () => route,
    history: () =>
      route._tag === 'Conversation'
        ? HistoryData.Loading()
        : HistoryData.Idle(),
    maybeActiveRun: () => Option.none(),
    maybeLastRun: () => Option.none(),
    live: () => [],
    draft: () => '',
    maybeSubmitting: () => Option.none(),
    maybeError: () => Option.none(),
  })
  return route._tag === 'Conversation'
    ? { model: nextModel, commands: loadConversation(route.sessionId) }
    : { model: nextModel }
}

const submittedPrompt = (model: Model): UpdateReturn => {
  if (
    model.route._tag !== 'Conversation' ||
    Option.isSome(model.maybeSubmitting) ||
    Option.isSome(model.maybeActiveRun)
  ) {
    return { model }
  }
  const text = model.draft.trim()
  if (text === '') {
    return { model }
  }
  return {
    model: modifyFields(model, {
      draft: () => '',
      maybeSubmitting: () => Option.some(text),
      maybeError: () => Option.none(),
    }),
    commands: [
      Command.SubmitPrompt({ sessionId: model.route.sessionId, text }),
    ],
  }
}

const fetchedPromptRuns = (
  model: Model,
  sessionId: string,
  runs: ReadonlyArray<Session.PromptRun>,
): UpdateReturn => {
  if (!isSelected(model, sessionId)) {
    return { model }
  }
  const maybeActive = Array.findFirst(
    runs,
    run => run.state === 'accepted' || run.state === 'running',
  )
  if (Option.isNone(maybeActive) && Option.isSome(model.maybeActiveRun)) {
    const activeId = model.maybeActiveRun.value.id
    if (!Array.some(runs, ({ id }) => id === activeId)) {
      return { model }
    }
  }
  const maybeLastRun = Array.last(runs)
  const nextModel = modifyFields(model, {
    maybeActiveRun: () => maybeActive,
    maybeLastRun: () =>
      Option.filter(
        maybeLastRun,
        run => run.state !== 'accepted' && run.state !== 'running',
      ),
  })
  return Option.isSome(model.maybeActiveRun) && Option.isNone(maybeActive)
    ? { model: nextModel, commands: [Command.FetchHistory({ sessionId })] }
    : { model: nextModel }
}

export const update = (model: Model, message: Message) =>
  Message.match<UpdateReturn>(message, {
    ClickedLink: ({ request }) =>
      UrlRequest.match<UpdateReturn>(request, {
        Internal: ({ url }) => ({
          model,
          commands: [Command.NavigateInternal({ url: urlToString(url) })],
        }),
        External: ({ href }) => ({
          model,
          commands: [Command.LoadExternal({ href })],
        }),
      }),
    ChangedUrl: ({ url }) => changedUrl(model, url),
    ClickedNewSession: () =>
      model.isCreatingSession
        ? { model }
        : {
            model: modifyFields(model, {
              isCreatingSession: () => true,
              maybeError: () => Option.none(),
            }),
            commands: [Command.CreateSession()],
          },
    UpdatedDraft: ({ value }) => ({
      model: modifyFields(model, { draft: () => value }),
    }),
    SubmittedPrompt: () => submittedPrompt(model),
    ClickedAbort: ({ promptId }) =>
      model.route._tag === 'Conversation'
        ? {
            model,
            commands: [
              Command.AbortPrompt({
                sessionId: model.route.sessionId,
                promptId,
              }),
            ],
          }
        : { model },
    SucceededFetchSessions: ({ sessions }) => ({
      model: modifyFields(model, {
        sessions: () => SessionsData.Success({ data: sessions }),
      }),
    }),
    FailedFetchSessions: ({ error }) => ({
      model: modifyFields(model, {
        sessions: () =>
          Option.match(AsyncData.getData(model.sessions), {
            onNone: () => SessionsData.Failure({ error }),
            onSome: data => SessionsData.Stale({ data, error }),
          }),
      }),
    }),
    SucceededFetchHistory: ({ sessionId, history }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              history: () => HistoryData.Success({ data: history }),
              live: () =>
                Option.isNone(model.maybeActiveRun) ? [] : model.live,
            }),
            commands: [Command.ScrollToLatest()],
          }
        : { model },
    FailedFetchHistory: ({ sessionId, error }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              history: () =>
                Option.match(AsyncData.getData(model.history), {
                  onNone: () => HistoryData.Failure({ error }),
                  onSome: data => HistoryData.Stale({ data, error }),
                }),
            }),
          }
        : { model },
    SucceededFetchPromptRuns: ({ sessionId, runs }) =>
      fetchedPromptRuns(model, sessionId, runs),
    FailedFetchPromptRuns: ({ sessionId, error }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              maybeError: () => Option.some(error),
            }),
          }
        : { model },
    SucceededCreateSession: ({ session }) => ({
      model: modifyFields(model, { isCreatingSession: () => false }),
      commands: [
        Command.NavigateInternal({
          url: conversationRouter({ sessionId: session.id }),
        }),
        Command.FetchSessions(),
      ],
    }),
    FailedCreateSession: ({ error }) => ({
      model: modifyFields(model, {
        isCreatingSession: () => false,
        maybeError: () => Option.some(error),
      }),
    }),
    SucceededSubmitPrompt: ({ sessionId, run }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              maybeSubmitting: () => Option.none(),
              maybeActiveRun: () => Option.some(run),
              live: () => [
                LiveEntry.User({ id: `prompt-${run.id}`, text: run.text }),
              ],
            }),
            commands: [Command.ScrollToLatest()],
          }
        : { model },
    FailedSubmitPrompt: ({ sessionId, text, error }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              draft: () => text,
              maybeSubmitting: () => Option.none(),
              maybeError: () => Option.some(error),
            }),
          }
        : { model },
    SucceededAbortPrompt: ({ sessionId, run }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              maybeActiveRun: () => Option.none(),
              maybeLastRun: () => Option.some(run),
            }),
            commands: loadConversation(sessionId),
          }
        : { model },
    FailedAbortPrompt: ({ sessionId, error }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              maybeError: () => Option.some(error),
            }),
          }
        : { model },
    ConnectedSessionEvents: ({ sessionId }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, { maybeError: () => Option.none() }),
            commands: loadConversation(sessionId),
          }
        : { model },
    FailedWatchSessionEvents: ({ sessionId }) =>
      isSelected(model, sessionId)
        ? {
            model: modifyFields(model, {
              maybeError: () =>
                Option.some('Live connection lost; reconnecting…'),
            }),
          }
        : { model },
    ReceivedSessionFrame: ({ sessionId, frame }) =>
      receiveFrame(model, sessionId, frame),
    TickedPromptRun: ({ sessionId }) =>
      isSelected(model, sessionId)
        ? { model, commands: [Command.FetchPromptRuns({ sessionId })] }
        : { model },
    CompletedScrollToLatest: () => ({ model }),
    CompletedNavigateInternal: () => ({ model }),
    CompletedLoadExternal: () => ({ model }),
  })
