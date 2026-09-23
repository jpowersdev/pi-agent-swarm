import * as Schema from "effect/Schema"

export const Create = Schema.Struct({
  prompt: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(20_000))
})
export interface Create extends Schema.Schema.Type<typeof Create> {}

export const State = Schema.Literals(["created", "running", "completed", "failed", "cancelled"])
export type State = typeof State.Type

export const Record = Schema.Struct({
  id: Schema.String,
  prompt: Schema.String,
  state: State,
  createdAt: Schema.Number,
  updatedAt: Schema.Number
})
export interface Record extends Schema.Schema.Type<typeof Record> {}
