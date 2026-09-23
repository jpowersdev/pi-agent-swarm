import { Option } from 'effect'
import { Command, given, message, model, story } from 'foldkit/story'
import { describe, expect, test } from 'vitest'

import * as Commands from './command'
import * as Session from './domain/session'
import { Message, update } from './main'
import { conversationModel, run } from './main.fixture'
import { LiveEntry } from './model'

const history: ReadonlyArray<Session.HistoryEntry> = [
  {
    id: 'user-1',
    role: 'user',
    text: 'Fix the test',
    toolName: null,
    isError: false,
    timestamp: '2026-01-01',
  },
]

describe('conversation update', () => {
  test('submits a draft once and displays the accepted prompt', () => {
    story(
      update,
      given(conversationModel),
      message(Message.UpdatedDraft({ value: '  Fix the test  ' })),
      message(Message.SubmittedPrompt()),
      Command.expectExact(
        Commands.SubmitPrompt({ sessionId: 'session-1', text: 'Fix the test' }),
      ),
      model(current => {
        expect(current.draft).toBe('')
        expect(Option.isSome(current.maybeSubmitting)).toBe(true)
      }),
      Command.resolve(
        Commands.SubmitPrompt,
        Message.SucceededSubmitPrompt({ sessionId: 'session-1', run }),
      ),
      Command.expectExact(Commands.ScrollToLatest()),
      Command.resolve(
        Commands.ScrollToLatest,
        Message.CompletedScrollToLatest(),
      ),
      model(current => {
        expect(current.live[0]).toMatchObject({
          _tag: 'User',
          text: 'Fix the test',
        })
        expect(Option.isSome(current.maybeActiveRun)).toBe(true)
      }),
    )
  })

  test('streams individual assistant deltas and refreshes after idle', () => {
    story(
      update,
      given(conversationModel),
      message(
        Message.ReceivedSessionFrame({
          sessionId: 'session-1',
          frame: Session.MessageStart.make({ sequence: 1, messageSequence: 1 }),
        }),
      ),
      message(
        Message.ReceivedSessionFrame({
          sessionId: 'session-1',
          frame: Session.MessageDelta.make({
            sequence: 2,
            messageSequence: 1,
            delta: 'All ',
          }),
        }),
      ),
      message(
        Message.ReceivedSessionFrame({
          sessionId: 'session-1',
          frame: Session.MessageDelta.make({
            sequence: 3,
            messageSequence: 1,
            delta: 'green.',
          }),
        }),
      ),
      model(current =>
        expect(current.live[0]).toMatchObject({
          _tag: 'Assistant',
          text: 'All green.',
        }),
      ),
      message(
        Message.ReceivedSessionFrame({
          sessionId: 'session-1',
          frame: Session.MessageEnd.make({
            sequence: 4,
            messageSequence: 1,
            content: 'Tests pass.',
            stopReason: 'stop',
          }),
        }),
      ),
      model(current =>
        expect(current.live[0]).toMatchObject({
          _tag: 'Assistant',
          text: 'Tests pass.',
        }),
      ),
      message(
        Message.ReceivedSessionFrame({
          sessionId: 'session-1',
          frame: Session.Status.make({ sequence: 5, status: 'idle' }),
        }),
      ),
      Command.expectExact(
        Commands.FetchHistory({ sessionId: 'session-1' }),
        Commands.FetchPromptRuns({ sessionId: 'session-1' }),
      ),
      Command.resolveAll(
        [
          Commands.FetchHistory,
          Message.SucceededFetchHistory({ sessionId: 'session-1', history }),
        ],
        [
          Commands.FetchPromptRuns,
          Message.SucceededFetchPromptRuns({
            sessionId: 'session-1',
            runs: [],
          }),
        ],
      ),
      Command.expectExact(Commands.ScrollToLatest()),
      Command.resolve(
        Commands.ScrollToLatest,
        Message.CompletedScrollToLatest(),
      ),
    )
  })

  test('retains an optimistic run when an older prompt-list response arrives', () => {
    story(
      update,
      given({ ...conversationModel, maybeActiveRun: Option.some(run) }),
      message(
        Message.SucceededFetchPromptRuns({ sessionId: 'session-1', runs: [] }),
      ),
      model(current =>
        expect(Option.isSome(current.maybeActiveRun)).toBe(true),
      ),
      message(
        Message.SucceededFetchPromptRuns({
          sessionId: 'another-session',
          runs: [],
        }),
      ),
      model(current =>
        expect(Option.isSome(current.maybeActiveRun)).toBe(true),
      ),
    )
  })

  test('restores the draft on submission failure, then accepts a new attempt', () => {
    story(
      update,
      given({
        ...conversationModel,
        maybeSubmitting: Option.some('Fix the test'),
      }),
      message(
        Message.FailedSubmitPrompt({
          sessionId: 'session-1',
          text: 'Fix the test',
          error: 'Offline',
        }),
      ),
      model(current => {
        expect(current.draft).toBe('Fix the test')
        expect(current.maybeError).toEqual(Option.some('Offline'))
      }),
      message(Message.SubmittedPrompt()),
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
    )
  })

  test('replaces ephemeral content with authoritative history when a run settles', () => {
    story(
      update,
      given({
        ...conversationModel,
        live: [LiveEntry.User({ id: 'prompt-run-1', text: 'Fix the test' })],
        maybeActiveRun: Option.some(run),
      }),
      message(
        Message.SucceededFetchPromptRuns({
          sessionId: 'session-1',
          runs: [
            {
              ...run,
              state: 'completed',
              finishedAt: 2,
              finalCommit: 'abc123',
            },
          ],
        }),
      ),
      Command.expectExact(Commands.FetchHistory({ sessionId: 'session-1' })),
      Command.resolve(
        Commands.FetchHistory,
        Message.SucceededFetchHistory({ sessionId: 'session-1', history }),
      ),
      Command.expectExact(Commands.ScrollToLatest()),
      Command.resolve(
        Commands.ScrollToLatest,
        Message.CompletedScrollToLatest(),
      ),
      model(current => {
        expect(current.live).toEqual([])
        expect(Option.isNone(current.maybeActiveRun)).toBe(true)
      }),
    )
  })
})
