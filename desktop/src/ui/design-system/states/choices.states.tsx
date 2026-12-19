// codegraph: states Choices
import { Choices } from '../kit.js'

const none = (): undefined => undefined

export const picked = () => (
  <Choices
    label="Where its repo goes"
    value="acme-co"
    choices={[
      { value: 'acme-co', says: 'Everyone in acme-co you add can see it.', tag: 'organisation' },
      { value: 'jono', says: 'Your own account.', tag: 'you' },
    ]}
    onChange={none}
  />
)

export const someOff = () => (
  <Choices
    label="Where its repo goes"
    value="jono"
    choices={[
      { value: 'mosaic-church', says: 'Not approved for codegraph.', tag: 'organisation', off: true },
      { value: 'old-club', says: 'Only its owners can make repos here.', tag: 'organisation', off: true },
      { value: 'jono', says: 'Your own account.', tag: 'you' },
    ]}
    onChange={none}
  />
)
