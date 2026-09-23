import { Option } from 'effect'
import { Document, Html, HtmlBuilder } from 'foldkit/html'

import { Message } from './message'
import { Model } from './model'
import { AppRoute, homeRouter } from './route'
import { conversationView, sessionNav } from './view/index'

const homeView = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [
      h.Class(
        'mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-8 text-center',
      ),
    ],
    [
      h.h1(
        [h.Class('text-4xl font-semibold tracking-tight text-slate-100')],
        ['Build with a swarm of one'],
      ),
      h.p(
        [h.Class('mt-5 max-w-xl text-base leading-8 text-slate-400')],
        [
          'Start a conversation. Pi edits a private Git workspace and runs your tests in an isolated Firecracker microVM.',
        ],
      ),
      h.p(
        [h.Class('mt-6 text-sm text-slate-500')],
        ['Choose New chat to get started.'],
      ),
    ],
  )

const notFoundView = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [
      h.Class(
        'mx-auto flex h-full max-w-xl flex-col items-center justify-center px-8 text-center',
      ),
    ],
    [
      h.h1(
        [h.Class('text-3xl font-semibold text-slate-100')],
        ['Page not found'],
      ),
      h.a(
        [
          h.Href(homeRouter()),
          h.Class(
            'mt-6 text-indigo-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-indigo-400',
          ),
        ],
        ['Return home'],
      ),
    ],
  )

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
  title: AppRoute.match(model.route, {
    Home: () => 'Agent swarm',
    Conversation: () => 'Conversation · Agent swarm',
    NotFound: () => 'Not found · Agent swarm',
  }),
  lang: 'en',
  body: h.div(
    [
      h.Class(
        'flex h-dvh flex-col overflow-hidden bg-slate-950 text-slate-100 md:flex-row',
      ),
    ],
    [
      sessionNav(model, h),
      h.main(
        [h.Class('min-h-0 flex-1')],
        [
          Option.match(model.maybeError, {
            onNone: () => h.empty,
            onSome: error =>
              h.p(
                [
                  h.Role('alert'),
                  h.Class(
                    'm-5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200',
                  ),
                ],
                [error],
              ),
          }),
          AppRoute.match(model.route, {
            Home: () => homeView(h),
            Conversation: () => conversationView(model, h),
            NotFound: () => notFoundView(h),
          }),
        ],
      ),
    ],
  ),
})
