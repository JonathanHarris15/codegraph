// codegraph: module github
import { readProjectConfig, ROOT_CONFIG, type ProjectConfig } from '../repo/index.js' // codegraph: wire reads a project repo's root config
import { ask, GithubRefused, json, listRepos, repoOf, whoAmI, type GithubRepo, type RawRepo } from './api.js'

/** The topic codegraph marks every project repo with (ADR 0049). */
export const PROJECT_TOPIC = 'codegraph-project'

/** Somewhere a person could make a project repo: their own account, or an
 *  organisation they belong to, with whether codegraph may make one there. */
export type RepoAccount = {
  login: string
  organisation: boolean
  /** The organisation has approved codegraph. Always so for a person's own account. */
  approved: boolean
  /** The person may make a repo here: approved, and the organisation lets members make repos. */
  mayMakeRepos: boolean
}

const RESTRICTED = /OAuth App access restrictions/i

const saidBy = async (answer: Response): Promise<string> => {
  try {
    return String(((await answer.json()) as { message?: unknown }).message ?? '')
  } catch {
    return ''
  }
}

/** Whether codegraph is let into an organisation: an organisation that has not
 *  approved it answers its own members' membership with a refusal that names
 *  the access restrictions (CG-12 research). */
const approvedIn = async (token: string, org: string): Promise<boolean> => {
  const answer = await ask(token, `/user/memberships/orgs/${encodeURIComponent(org)}`)
  if (answer.status !== 403) return true
  return !RESTRICTED.test(await saidBy(answer))
}

/** Every place the person may be offered for a new project repo, organisations
 *  first, then their own account. */
export const listRepoAccounts = async (token: string): Promise<RepoAccount[]> => {
  const [login, memberships] = await Promise.all([
    whoAmI(token),
    json(token, '/user/memberships/orgs?state=active&per_page=100') as Promise<{ role?: string; organization?: { login?: string } }[]>,
  ])
  const orgs = await Promise.all(
    memberships.flatMap((m) => (m.organization?.login ? [{ login: m.organization.login, admin: m.role === 'admin' }] : [])).map(async ({ login: org, admin }) => {
      const approved = await approvedIn(token, org)
      let membersMayMake = true
      if (approved) {
        // GitHub leaves the setting out for members who may not see it; then trying will tell.
        const about = (await json(token, `/orgs/${encodeURIComponent(org)}`)) as { members_can_create_repositories?: boolean }
        membersMayMake = about.members_can_create_repositories !== false
      }
      return { login: org, organisation: true, approved, mayMakeRepos: approved && (admin || membersMayMake) }
    }),
  )
  return [...orgs, { login, organisation: false, approved: true, mayMakeRepos: true }]
}

/** Makes a private project repo, in an organisation when one is named and
 *  otherwise in the person's own account, and marks it with the topic. A
 *  refusal says why in words for the person; nothing is made when GitHub
 *  refuses. Told not to mark it, it makes a repo laid out as a project repo
 *  that is not one, as a member's loose sketches repo is (ADR 0050). */
export const makeProjectRepo = async (
  token: string,
  { name, organisation = '', marked = true }: { name: string; organisation?: string; marked?: boolean },
): Promise<GithubRepo> => {
  const where = organisation ? `/orgs/${encodeURIComponent(organisation)}/repos` : '/user/repos'
  const answer = await ask(token, where, 'POST', { name, private: true, auto_init: false, description: 'A codegraph project' })
  if (!answer.ok) {
    const said = await saidBy(answer)
    const place = organisation || 'your account'
    if (answer.status === 422) throw new GithubRefused(`There is already a repo called ${name} in ${place}.`)
    if (answer.status === 401) throw new GithubRefused('GitHub did not accept that token.')
    if (RESTRICTED.test(said)) throw new GithubRefused(`${organisation} has not approved codegraph yet. Ask one of its owners to approve it.`)
    if (answer.status === 403 || answer.status === 404) throw new GithubRefused(`You can’t make repos in ${place}.`)
    throw new GithubRefused(`GitHub answered ${answer.status}.`)
  }
  const made = repoOf((await answer.json()) as RawRepo)
  if (!marked) return made
  const topicked = await ask(token, `/repos/${made.fullName}/topics`, 'PUT', { names: [PROJECT_TOPIC] })
  if (!topicked.ok) throw new GithubRefused(`GitHub made ${made.fullName} but would not mark it as a codegraph project.`)
  return { ...made, topics: [PROJECT_TOPIC] }
}

/** The root config of a repo on GitHub, as a project's; null when it has none,
 *  or one that does not name a project. */
const configOf = async (token: string, repo: GithubRepo): Promise<ProjectConfig | null> => {
  const answer = await ask(token, `/repos/${repo.fullName}/contents/${ROOT_CONFIG}`)
  if (!answer.ok) return null
  const body = (await answer.json()) as { content?: string }
  return readProjectConfig(body.content ? Buffer.from(body.content, 'base64').toString('utf8') : '')
}

/** A project repo the person can read, with the project its root config names. */
export type FoundProjectRepo = { repo: GithubRepo; config: ProjectConfig }

/** Every project repo the person can read on GitHub, whoever made it: the
 *  repos with the topic whose root config names a project (ADR 0049). */
export const projectRepos = async (token: string): Promise<FoundProjectRepo[]> => {
  const marked = (await listRepos(token)).filter((r) => r.topics.includes(PROJECT_TOPIC))
  const configs = await Promise.all(marked.map((repo) => configOf(token, repo)))
  return marked.flatMap((repo, i) => {
    const config = configs[i]
    return config ? [{ repo, config }] : []
  })
}
