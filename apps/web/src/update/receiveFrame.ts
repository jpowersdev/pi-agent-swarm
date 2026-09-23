import { Array, Match } from 'effect'
import { Update } from 'foldkit'
import { modifyFields } from 'foldkit/struct'

import * as Session from '../domain/session'
import { Message } from '../message'
import { LiveEntry, Model } from '../model'
import { loadConversation } from './requests'

export const receiveFrame = (
  model: Model,
  sessionId: string,
  frame: Session.Frame,
): Update.Return<Model, Message> => {
  if (
    model.route._tag !== 'Conversation' ||
    model.route.sessionId !== sessionId
  ) {
    return { model }
  }
  return Match.value(frame).pipe(
    Match.withReturnType<Update.Return<Model, Message>>(),
    Match.tagsExhaustive({
      Status: ({ status }) =>
        status === 'idle'
          ? { model, commands: loadConversation(sessionId) }
          : { model },
      MessageStart: ({ messageSequence }) => ({
        model: modifyFields(model, {
          live: Array.append(
            LiveEntry.Assistant({
              id: `assistant-${messageSequence}`,
              messageSequence,
              text: '',
            }),
          ),
        }),
      }),
      MessageDelta: ({ messageSequence, delta }) => ({
        model: modifyFields(model, {
          live: Array.map(entry =>
            LiveEntry.match(entry, {
              User: () => entry,
              Tool: () => entry,
              Assistant: assistant =>
                assistant.messageSequence === messageSequence
                  ? LiveEntry.Assistant({
                      id: assistant.id,
                      messageSequence,
                      text: assistant.text + delta,
                    })
                  : entry,
            }),
          ),
        }),
      }),
      MessageEnd: ({ messageSequence, content }) => ({
        model: modifyFields(model, {
          live: Array.map(entry =>
            LiveEntry.match(entry, {
              User: () => entry,
              Tool: () => entry,
              Assistant: assistant =>
                assistant.messageSequence === messageSequence
                  ? LiveEntry.Assistant({
                      id: assistant.id,
                      messageSequence,
                      text: content,
                    })
                  : entry,
            }),
          ),
        }),
      }),
      ToolStarted: ({ sequence, toolName }) => ({
        model: modifyFields(model, {
          live: Array.append(
            LiveEntry.Tool({
              id: `tool-${sequence}`,
              toolName,
              state: 'Started',
              isError: false,
            }),
          ),
        }),
      }),
      ToolFinished: ({ sequence, toolName, isError }) => ({
        model: modifyFields(model, {
          live: Array.append(
            LiveEntry.Tool({
              id: `tool-${sequence}`,
              toolName,
              state: 'Finished',
              isError,
            }),
          ),
        }),
      }),
    }),
  )
}
