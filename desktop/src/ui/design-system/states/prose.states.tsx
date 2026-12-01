// codegraph: states Prose
import { Prose } from '../prose.js'

export const paragraph = () => (
  <Prose text="Keep each **module** behind a small front door, so a page never reaches into its files." />
)
export const list = () => <Prose text={'Before you start:\n\n- Read the map.\n- Call `check`.\n- Ask before you delete anything.'} />
export const code = () => <Prose text={'Run it like this:\n\n```\nnpm run dev\n```'} />
