import * as Pi from "@earendil-works/pi-coding-agent"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"

export const Entry = Schema.Struct({
  id: Schema.String,
  role: Schema.Literals(["user", "assistant", "tool"]),
  text: Schema.String,
  toolName: Schema.NullOr(Schema.String),
  isError: Schema.Boolean,
  timestamp: Schema.String
})
export interface Entry extends Schema.Schema.Type<typeof Entry> {}

export class Error extends Schema.TaggedError<Error>()("ConversationHistoryError", {
  message: Schema.String
}) {}

const toolName = (content: unknown): string | null => {
  if (!Array.isArray(content)) return null
  const call: unknown = content.find((part: unknown) =>
    typeof part === "object" && part !== null && "type" in part && part.type === "toolCall"
  )
  return typeof call === "object" && call !== null && "name" in call && typeof call.name === "string"
    ? call.name
    : null
}

const text = (content: unknown): string => {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  return content.flatMap((part: unknown) =>
    typeof part === "object" && part !== null && "type" in part && part.type === "text" &&
      "text" in part && typeof part.text === "string"
      ? [part.text]
      : []).join("")
}

/** Pi owns parsing, migrations, and active conversation-tree traversal. */
export const project = (jsonl: string, sessionId: string): Effect.Effect<ReadonlyArray<Entry>, Error> =>
  Effect.try({
    try: () => {
      if (jsonl === "") return []
      // Pi's tolerant parser is only used after validating every physical line.
      for (const line of jsonl.split("\n")) {
        if (line.trim() !== "") JSON.parse(line)
      }
      const manager = Pi.SessionManager.inMemory("", undefined, Pi.parseSessionEntries(jsonl))
      if (manager.getSessionId() !== sessionId) {
        throw new globalThis.Error("Stored Pi session ID does not match the requested session")
      }
      return manager.getBranch().flatMap((entry): Array<Entry> => {
        if (entry.type !== "message") return []
        const message = entry.message
        if (message.role === "user" || message.role === "assistant") {
          const content = text(message.content)
          const requestedTool = message.role === "assistant" ? toolName(message.content) : null
          if (message.role === "assistant" && content === "" && requestedTool === null) return []
          return [{
            id: entry.id,
            role: message.role,
            text: content,
            toolName: requestedTool,
            isError: false,
            timestamp: entry.timestamp
          }]
        }
        if (message.role === "toolResult") {
          return [{
            id: entry.id,
            role: "tool",
            text: text(message.content),
            toolName: message.toolName,
            isError: message.isError,
            timestamp: entry.timestamp
          }]
        }
        return []
      })
    },
    catch: (cause) => new Error({ message: cause instanceof globalThis.Error ? cause.message : String(cause) })
  })
