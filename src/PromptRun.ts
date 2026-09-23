import { Session } from "@jpowersdev/effect-pi"
import * as Schema from "effect/Schema"

export const Submit = Schema.Struct({
  text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(20_000))
})
export interface Submit extends Schema.Schema.Type<typeof Submit> {}

export const State = Schema.Literals(["accepted", "running", "completed", "failed", "aborted"])
export type State = typeof State.Type

export const Record = Schema.Struct({
  id: Schema.String,
  sessionId: Session.Id,
  text: Schema.String,
  state: State,
  createdAt: Schema.Number,
  finishedAt: Schema.NullOr(Schema.Number),
  finalCommit: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String)
})
export interface Record extends Schema.Schema.Type<typeof Record> {}
