import { Session } from "@jpowersdev/effect-pi"
import * as Schema from "effect/Schema"

/** Discoverable metadata only. Pi's KeyValueStore document owns the conversation. */
export const Record = Schema.Struct({
  id: Session.Id,
  createdAt: Schema.Number
})
export interface Record extends Schema.Schema.Type<typeof Record> {}
