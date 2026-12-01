// codegraph: states Field
import { Field } from '../kit.js'

export const empty = () => <Field label="What is it called?" value="" placeholder="Mosaic Manager" onChange={() => undefined} />
export const filled = () => <Field label="What is it called?" value="Notes app" onChange={() => undefined} />
export const password = () => <Field label="Token" value="made-up-words" password onChange={() => undefined} />
