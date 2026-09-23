import * as it from "@effect/vitest"
import * as Effect from "effect/Effect"

import * as ConversationHistory from "../src/ConversationHistory.js"

const header = { type: "session", version: 3, id: "conversation-1", timestamp: "2026-01-01T00:00:00.000Z", cwd: "/workspace" }
const message = (id: string, parentId: string | null, role: string, content: ReadonlyArray<unknown>) => ({
  type: "message", id, parentId, timestamp: "2026-01-01T00:00:01.000Z",
  message: { role, content, timestamp: 1, stopReason: "stop", toolName: "run_tests", isError: false }
})

it.effect("projects the active Pi branch with individual assistant messages and tool results", () =>
  Effect.gen(function* () {
    const document = [
      header,
      message("user-1", null, "user", [{ type: "text", text: "Fix it" }]),
      message("assistant-1", "user-1", "assistant", [
        { type: "text", text: "I will test." },
        { type: "toolCall", id: "call-1", name: "run_tests", arguments: {} }
      ]),
      message("tool-1", "assistant-1", "toolResult", [{ type: "text", text: "Tests: PASS" }]),
      message("abandoned", "tool-1", "assistant", [{ type: "text", text: "Old branch" }]),
      message("empty-assistant", "tool-1", "assistant", []),
      message("assistant-2", "empty-assistant", "assistant", [{ type: "text", text: "All tests pass." }])
    ].map((entry) => JSON.stringify(entry)).join("\n") + "\n"

    const history = yield* ConversationHistory.project(document, "conversation-1")
    it.expect(history.map((entry) => [entry.id, entry.role, entry.text])).toEqual([
      ["user-1", "user", "Fix it"],
      ["assistant-1", "assistant", "I will test."],
      ["tool-1", "tool", "Tests: PASS"],
      ["assistant-2", "assistant", "All tests pass."]
    ])
    it.expect(history[1]?.toolName).toBe("run_tests")
    it.expect(history[2]?.toolName).toBe("run_tests")
  }))

it.effect("rejects invalid JSONL rather than silently shortening history", () =>
  Effect.gen(function* () {
    it.expect((yield* Effect.flip(ConversationHistory.project(`${JSON.stringify(header)}\n{broken`, "conversation-1")))._tag)
      .toBe("ConversationHistoryError")
    it.expect((yield* Effect.flip(ConversationHistory.project(`${JSON.stringify(header)}\n`, "wrong-session")))._tag)
      .toBe("ConversationHistoryError")
  }))
