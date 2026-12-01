// codegraph: states Lines
import { Lines } from '../kit.js'

export const empty = () => <Lines label="What your agents are told" value="" rows={6} onChange={() => undefined} />
export const filled = () => <Lines label="What your agents are told" value={'# Before you start\n\n- Read the map first.\n- Ask before you delete anything.'} rows={6} onChange={() => undefined} />
export const mono = () => <Lines label="What your agents are told" value={'# Before you start\n\n- Read the map first.\n- Ask before you delete anything.'} rows={6} mono onChange={() => undefined} />
export const readOnly = () => <Lines label="An older version" value={'# Before you start\n\n- Read the map first.\n- Ask before you delete anything.'} rows={6} mono readOnly />
