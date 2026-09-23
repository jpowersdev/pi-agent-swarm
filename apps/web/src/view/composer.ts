import { Option } from 'effect'
import { Html, HtmlBuilder } from 'foldkit/html'

import { Button, Textarea } from '@foldkit/ui'

import { Message } from '../message'
import { Model } from '../model'

export const composerView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const isBusy =
    Option.isSome(model.maybeActiveRun) || Option.isSome(model.maybeSubmitting)
  return h.form(
    [
      h.Class('rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-xl'),
      h.OnSubmit(Message.SubmittedPrompt()),
    ],
    [
      Textarea.view(
        {
          id: 'prompt',
          value: model.draft,
          rows: 3,
          placeholder: 'Ask Pi to inspect or change the code…',
          isDisabled: isBusy,
          onInput: value => Message.UpdatedDraft({ value }),
          toView: attributes =>
            h.div(
              [],
              [
                h.label(
                  [
                    ...attributes.label,
                    h.Class('mb-2 block text-sm font-medium text-slate-200'),
                  ],
                  ['Message Pi'],
                ),
                h.textarea([
                  ...attributes.textarea,
                  h.AriaRequired(true),
                  h.Class(
                    'w-full resize-y rounded-lg border border-slate-600 bg-slate-950 px-3 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-400',
                  ),
                ]),
              ],
            ),
        },
        h,
      ),
      h.div(
        [h.Class('mt-3 flex items-center justify-between gap-4')],
        [
          h.p(
            [h.Class('text-xs text-slate-400')],
            ['Pi has workspace tools, not host Bash.'],
          ),
          Option.match(model.maybeActiveRun, {
            onNone: () =>
              Button.view(
                {
                  type: 'submit',
                  isDisabled: model.draft.trim() === '' || isBusy,
                  toView: attributes =>
                    h.button(
                      [
                        ...attributes.button,
                        h.Class(
                          'rounded-lg bg-indigo-500 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 data-[disabled]:opacity-50',
                        ),
                      ],
                      [
                        Option.isSome(model.maybeSubmitting)
                          ? 'Sending…'
                          : 'Send',
                      ],
                    ),
                },
                h,
              ),
            onSome: run =>
              Button.view(
                {
                  type: 'button',
                  onClick: Message.ClickedAbort({ promptId: run.id }),
                  toView: attributes =>
                    h.button(
                      [
                        ...attributes.button,
                        h.Class(
                          'rounded-lg border border-rose-500/50 px-5 py-2 text-sm font-medium text-rose-200 hover:bg-rose-500/10 focus-visible:outline-2 focus-visible:outline-rose-400',
                        ),
                      ],
                      ['Stop'],
                    ),
                },
                h,
              ),
          }),
        ],
      ),
    ],
  )
}
