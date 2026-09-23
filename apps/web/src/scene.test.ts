import { Option } from 'effect'
import {
  Command,
  click,
  expect,
  given,
  label,
  role,
  scene,
  submit,
  text,
  type,
} from 'foldkit/scene'
import { describe, test } from 'vitest'

import * as Commands from './command'
import { Message, update, view } from './main'
import { conversationModel, run } from './main.fixture'
import { HistoryData } from './model'
import { AppRoute } from './route'

describe('chat screen', () => {
  test('offers new chat on the home page', () => {
    scene(
      { update, view },
      given({
        ...conversationModel,
        route: AppRoute.Home(),
        history: HistoryData.Idle(),
      }),
      expect(role('heading', { name: 'Build with a swarm of one' })).toExist(),
      click(role('button', { name: 'New chat' })),
      expect(role('button', { name: 'Creating…' })).toExist(),
      Command.expectExact(Commands.CreateSession()),
      Command.resolve(
        Commands.CreateSession,
        Message.FailedCreateSession({ error: 'Unavailable' }),
      ),
      expect(text('Unavailable')).toExist(),
    )
  })

  test('submitting a prompt replaces the composer with Stop', () => {
    scene(
      { update, view },
      given(conversationModel),
      expect(label('Message Pi')).toExist(),
      type(label('Message Pi'), 'Fix the test'),
      submit(role('form')),
      expect(role('button', { name: 'Sending…' })).toExist(),
      Command.expectExact(
        Commands.SubmitPrompt({ sessionId: 'session-1', text: 'Fix the test' }),
      ),
      Command.resolve(
        Commands.SubmitPrompt,
        Message.SucceededSubmitPrompt({ sessionId: 'session-1', run }),
      ),
      Command.expectExact(Commands.ScrollToLatest()),
      Command.resolve(
        Commands.ScrollToLatest,
        Message.CompletedScrollToLatest(),
      ),
      expect(role('button', { name: 'Stop' })).toExist(),
      expect(text('Fix the test')).toExist(),
    )
  })

  test('submission errors keep the draft and explain what failed', () => {
    scene(
      { update, view },
      given({ ...conversationModel, draft: 'Fix the test' }),
      submit(role('form')),
      Command.expectExact(
        Commands.SubmitPrompt({ sessionId: 'session-1', text: 'Fix the test' }),
      ),
      Command.resolve(
        Commands.SubmitPrompt,
        Message.FailedSubmitPrompt({
          sessionId: 'session-1',
          text: 'Fix the test',
          error: 'Connection failed',
        }),
      ),
      expect(label('Message Pi')).toHaveValue('Fix the test'),
      expect(role('alert')).toExist(),
      expect(text('Connection failed')).toExist(),
    )
  })

  test('a running prompt offers an abort action', () => {
    scene(
      { update, view },
      given({ ...conversationModel, maybeActiveRun: Option.some(run) }),
      click(role('button', { name: 'Stop' })),
      Command.expectExact(
        Commands.AbortPrompt({ sessionId: 'session-1', promptId: run.id }),
      ),
      Command.resolve(
        Commands.AbortPrompt,
        Message.FailedAbortPrompt({
          sessionId: 'session-1',
          error: 'Try again',
        }),
      ),
      expect(text('Try again')).toExist(),
    )
  })
})
