import * as Command from '../command'

export const loadConversation = (sessionId: string) => [
  Command.FetchHistory({ sessionId }),
  Command.FetchPromptRuns({ sessionId }),
]
