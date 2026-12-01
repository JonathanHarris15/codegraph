// codegraph: module schemas
// codegraph: front door checkerFor
import { z } from 'zod'

/** A check for one store's records, built from the JSON Schema beside the
 *  module that keeps it (ADR 0023). The module runs it on every record right
 *  before writing it, so a record that does not fit the shape fails loudly
 *  instead of being saved. Words the checker does not know, like `pointsAt`,
 *  are for the map and change nothing here. */
export const checkerFor = (schema: object, store: string): ((record: unknown) => void) => {
  const shape = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0])
  return (record) => {
    const checked = shape.safeParse(record)
    if (checked.success) return
    const issues = checked.error.issues.map((issue) => `  ${issue.path.length ? issue.path.join('.') : '(the record)'}: ${issue.message}`)
    throw new Error(`${store}: this record does not fit the store's shape, so it was not written.\n${issues.join('\n')}`)
  }
}
