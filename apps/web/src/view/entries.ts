import clsx from 'clsx'
import { Html, HtmlBuilder } from 'foldkit/html'

import * as Session from '../domain/session'
import { Message } from '../message'
import { LiveEntry } from '../model'

export const historyRow = (
  entry: Session.HistoryEntry,
  h: HtmlBuilder<Message>,
): Html =>
  h.keyed('li')(
    entry.id,
    [h.Class('py-4')],
    [
      h.article(
        [
          h.Class(
            clsx('rounded-2xl border px-5 py-4', {
              'ml-auto max-w-[85%] border-indigo-500/30 bg-indigo-500/10':
                entry.role === 'user',
              'border-slate-700 bg-slate-900': entry.role === 'assistant',
              'border-amber-500/20 bg-amber-500/5': entry.role === 'tool',
            }),
          ),
        ],
        [
          h.h2(
            [
              h.Class(
                'mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400',
              ),
            ],
            [
              entry.role === 'user'
                ? 'You'
                : entry.role === 'tool'
                  ? `Tool · ${entry.toolName ?? 'unknown'}`
                  : entry.toolName === null
                    ? 'Pi'
                    : `Pi · calling ${entry.toolName}`,
            ],
          ),
          entry.text === ''
            ? entry.toolName === null
              ? h.empty
              : h.p(
                  [h.Class('text-sm text-slate-400')],
                  ['Requested tool execution'],
                )
            : h.pre(
                [
                  h.Class(
                    'whitespace-pre-wrap break-words font-sans text-sm leading-7 text-slate-100',
                  ),
                ],
                [entry.text],
              ),
          entry.isError
            ? h.p(
                [h.Class('mt-2 text-xs font-medium text-rose-300')],
                ['Tool reported an error'],
              )
            : h.empty,
        ],
      ),
    ],
  )

export const liveRow = (entry: LiveEntry, h: HtmlBuilder<Message>): Html =>
  h.keyed('li')(
    entry.id,
    [h.Class('py-4')],
    [
      h.article(
        [
          h.Class(
            clsx('rounded-2xl border px-5 py-4', {
              'ml-auto max-w-[85%] border-indigo-500/30 bg-indigo-500/10':
                entry._tag === 'User',
              'border-slate-700 bg-slate-900': entry._tag === 'Assistant',
              'border-amber-500/20 bg-amber-500/5': entry._tag === 'Tool',
            }),
          ),
        ],
        [
          h.h2(
            [
              h.Class(
                'mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400',
              ),
            ],
            [
              LiveEntry.match(entry, {
                User: () => 'You',
                Assistant: () => 'Pi · live',
                Tool: ({ toolName, state }) =>
                  `${toolName} · ${state === 'Started' ? 'running' : 'finished'}`,
              }),
            ],
          ),
          LiveEntry.match(entry, {
            User: ({ text }) =>
              h.pre(
                [
                  h.Class(
                    'whitespace-pre-wrap break-words font-sans text-sm text-slate-100',
                  ),
                ],
                [text],
              ),
            Assistant: ({ text }) =>
              h.pre(
                [
                  h.Class(
                    'whitespace-pre-wrap break-words font-sans text-sm leading-7 text-slate-100',
                  ),
                ],
                [text === '' ? 'Thinking…' : text],
              ),
            Tool: ({ isError }) =>
              isError
                ? h.p([h.Class('text-xs text-rose-300')], ['Tool failed'])
                : h.empty,
          }),
        ],
      ),
    ],
  )
