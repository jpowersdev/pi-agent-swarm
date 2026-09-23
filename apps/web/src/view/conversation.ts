import { Array, Option } from 'effect'
import { AsyncData } from 'foldkit'
import { Html, HtmlBuilder } from 'foldkit/html'

import { Message } from '../message'
import { Model } from '../model'
import { composerView } from './composer'
import { historyRow, liveRow } from './entries'

const historyView = (model: Model, h: HtmlBuilder<Message>): Html =>
  AsyncData.matchDataSplitEmpty(model.history, {
    onIdle: () => h.empty,
    onLoading: () =>
      h.p(
        [h.Class('py-12 text-center text-slate-400')],
        ['Loading conversation…'],
      ),
    onFailure: error =>
      h.p(
        [h.Role('alert'), h.Class('py-12 text-center text-rose-300')],
        [error],
      ),
    onData: entries =>
      Array.match(entries, {
        onEmpty: () =>
          h.p(
            [h.Class('py-12 text-center text-slate-400')],
            ['Send a message to begin this conversation.'],
          ),
        onNonEmpty: entries =>
          h.ol(
            [h.AriaLabel('Conversation history')],
            Array.map(entries, entry => historyRow(entry, h)),
          ),
      }),
  })

const runSummary = (model: Model, h: HtmlBuilder<Message>): Html =>
  Option.match(model.maybeLastRun, {
    onNone: () => h.empty,
    onSome: run =>
      h.p(
        [h.AriaLive('polite'), h.Class('mb-3 text-xs text-slate-400')],
        [
          run.state === 'completed'
            ? `Completed · commit ${run.finalCommit ?? 'unchanged'}`
            : run.state === 'aborted'
              ? 'Stopped'
              : `${run.state}: ${run.error ?? 'No further details'}`,
        ],
      ),
  })

export const conversationView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [
      h.Class(
        'mx-auto flex h-full w-full max-w-4xl flex-col px-4 py-5 md:px-10 md:py-7',
      ),
    ],
    [
      h.header(
        [h.Class('border-b border-slate-800 pb-5')],
        [
          h.h1(
            [h.Class('text-xl font-semibold text-slate-100')],
            ['Conversation'],
          ),
          h.p(
            [h.Class('mt-1 text-xs font-mono text-slate-500')],
            [model.route._tag === 'Conversation' ? model.route.sessionId : ''],
          ),
        ],
      ),
      h.div(
        [h.Class('min-h-0 flex-1 overflow-y-auto py-3')],
        [
          historyView(model, h),
          Array.match(model.live, {
            onEmpty: () => h.empty,
            onNonEmpty: entries =>
              h.ol(
                [h.AriaLabel('Live activity'), h.AriaLive('polite')],
                Array.map(entries, entry => liveRow(entry, h)),
              ),
          }),
          h.div([h.Id('conversation-bottom'), h.Class('h-px')]),
        ],
      ),
      runSummary(model, h),
      composerView(model, h),
    ],
  )
