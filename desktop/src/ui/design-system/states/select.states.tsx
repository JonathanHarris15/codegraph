// codegraph: states Select
import { Select } from '../kit.js'

export const picked = () => (
  <Select label="Branch" value="main" options={['main', 'design-pass', 'fix-sign-in']} onChange={() => undefined} />
)
