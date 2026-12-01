// codegraph: states Waiting
import { Waiting } from '../kit.js'

export const justStarted = () => (
  <Waiting what="Reading the code…" slow="Still reading. A big repo takes a while the first time." />
)
