import clsx from 'clsx'
import { Array } from 'effect'
import { AsyncData } from 'foldkit'
import { Html, HtmlBuilder } from 'foldkit/html'

import { Button } from '@foldkit/ui'

import * as Session from '../domain/session'
import { Message } from '../message'
import { Model } from '../model'
import { conversationRouter, homeRouter } from '../route'

const sessionLabel = (session: Session.Session): string =>
  `Conversation ${session.id.slice(0, 8)}`

const sessionList = (model: Model, h: HtmlBuilder<Message>): Html =>
  AsyncData.matchDataSplitEmpty(model.sessions, {
    onIdle: () => h.empty,
    onLoading: () =>
      h.p([h.Class('text-sm text-slate-400')], ['Loading conversations…']),
    onFailure: error =>
      h.p([h.Role('alert'), h.Class('text-sm text-rose-300')], [error]),
    onData: sessions =>
      Array.match(sessions, {
        onEmpty: () =>
          h.p([h.Class('text-sm text-slate-400')], ['No conversations yet.']),
        onNonEmpty: sessions =>
          h.ul(
            [h.Class('flex gap-2 md:block md:space-y-1')],
            Array.map(Array.reverse(sessions), session =>
              h.keyed('li')(
                session.id,
                [h.Class('shrink-0')],
                [
                  h.a(
                    [
                      h.Href(conversationRouter({ sessionId: session.id })),
                      h.Class(
                        clsx(
                          'block truncate rounded-lg px-3 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-indigo-400',
                          {
                            'bg-slate-800 text-white':
                              model.route._tag === 'Conversation' &&
                              model.route.sessionId === session.id,
                            'text-slate-300 hover:bg-slate-900 hover:text-white':
                              model.route._tag !== 'Conversation' ||
                              model.route.sessionId !== session.id,
                          },
                        ),
                      ),
                    ],
                    [sessionLabel(session)],
                  ),
                ],
              ),
            ),
          ),
      }),
  })

export const sessionNav = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.aside(
    [
      h.Class(
        'flex w-full shrink-0 flex-col border-b border-slate-800 bg-slate-950 p-4 md:h-full md:w-72 md:border-b-0 md:border-r md:p-5',
      ),
    ],
    [
      h.div(
        [h.Class('mb-4 flex items-center justify-between gap-3 md:mb-8')],
        [
          h.a(
            [
              h.Href(homeRouter()),
              h.Class('text-lg font-semibold tracking-tight text-slate-100'),
            ],
            ['Agent swarm'],
          ),
          Button.view(
            {
              onClick: Message.ClickedNewSession(),
              isDisabled: model.isCreatingSession,
              toView: attributes =>
                h.button(
                  [
                    ...attributes.button,
                    h.Class(
                      'rounded-lg bg-indigo-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 data-[disabled]:opacity-50',
                    ),
                  ],
                  [model.isCreatingSession ? 'Creating…' : 'New chat'],
                ),
            },
            h,
          ),
        ],
      ),
      h.nav(
        [
          h.AriaLabel('Conversations'),
          h.Class(
            'min-h-0 flex-1 overflow-x-auto md:overflow-x-visible md:overflow-y-auto',
          ),
        ],
        [
          h.p(
            [
              h.Class(
                'mb-3 hidden text-xs font-semibold uppercase tracking-widest text-slate-400 md:block',
              ),
            ],
            ['Your conversations'],
          ),
          sessionList(model, h),
        ],
      ),
      h.p(
        [
          h.Class(
            'mt-6 hidden text-xs leading-relaxed text-slate-500 md:block',
          ),
        ],
        [
          'Private to this computer. Agent edits are checkpointed in Git; tests run in Firecracker.',
        ],
      ),
    ],
  )
