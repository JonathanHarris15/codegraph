// codegraph: module github
import { readProjectConfig, type ProjectConfig } from '../repo/index.js' // codegraph: wire reads a project repo's root config
import { ask, GithubRefused, json, listRepos, repoOf, rootConfigText, whoAmI, type GithubRepo, type RawRepo } from './api.js'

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

/** Where a member of an organisation asks its admins to approve codegraph,
 *  named by codegraph's GitHub app. */
export const approvalPageFor = (clientId: string): string => `https://github.com/settings/connections/applications/${encodeURIComponent(clientId)}`

/** Every repo account the person may be offered for a new project repo, organisations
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

/** Why GitHub would not make a repo, in words for the person. */
const refusalOf = async (answer: Response, name: string, organisation: string): Promise<GithubRefused> => {
  const body = (await answer.json().catch(() => ({}))) as { message?: string; errors?: { message?: string }[] }
  const said = [body.message ?? '', ...(body.errors ?? []).map((e) => e.message ?? '')].join(' ')
  const place = organisation || 'your account'
  if (answer.status === 422 && /already exists/i.test(said)) return new GithubRefused(`There is already a repo called ${name} in ${place}.`)
  if (answer.status === 422) return new GithubRefused(`GitHub won’t take ${name} as a repo name. Try letters, numbers and hyphens.`)
  if (answer.status === 401) return new GithubRefused('GitHub did not accept that token.')
  if (RESTRICTED.test(said)) return new GithubRefused(`${organisation} has not approved codegraph yet. Ask one of its owners to approve it.`)
  if (answer.status === 403 || answer.status === 404) return new GithubRefused(`You can’t make repos in ${place}.`)
  return new GithubRefused(`GitHub answered ${answer.status}.`)
}

/** Makes an empty private repo, in an organisation when one is named and
 *  otherwise in the person's own account: one of codegraph's own, a project
 *  repo or a loose sketches repo. A refusal says why in words for the person;
 *  nothing is made when GitHub refuses. */
export const makeRepo = async (token: string, { name, organisation = '' }: { name: string; organisation?: string }): Promise<GithubRepo> => {
  const where = organisation ? `/orgs/${encodeURIComponent(organisation)}/repos` : '/user/repos'
  const answer = await ask(token, where, 'POST', { name, private: true, auto_init: false, description: 'Made by codegraph' })
  if (!answer.ok) throw await refusalOf(answer, name, organisation)
  return repoOf((await answer.json()) as RawRepo)
}

/** Marks a repo as a project repo with the topic, so it is listed as one (ADR
 *  0049). Safe to ask again: GitHub sets the topics, it does not add to them. */
export const markAsProjectRepo = async (token: string, fullName: string): Promise<void> => {
  const answer = await ask(token, `/repos/${fullName}/topics`, 'PUT', { names: [PROJECT_TOPIC] })
  if (!answer.ok) throw new GithubRefused(`GitHub would not mark ${fullName} as a codegraph project.`)
}

/** Whether GitHub has a repo the person can read at owner/name. */
export const repoExists = async (token: string, fullName: string): Promise<boolean> => {
  const answer = await ask(token, `/repos/${fullName}`)
  if (answer.ok) return true
  if (answer.status === 404) return false
  throw new GithubRefused(`GitHub answered ${answer.status}.`)
}

/** A project repo the person can read, with the project its root config names. */
export type FoundProjectRepo = { repo: GithubRepo; config: ProjectConfig }

/** How many pages of a hundred repos to read looking for project repos. */
const PAGES = 10

/** Every project repo the person can read on GitHub, whoever made it: the
 *  repos with the topic whose root config names a project (ADR 0049). It reads
 *  the person's repos most recently pushed first; `complete` is false when it
 *  stopped before the end, so a project not found is not proof it has gone. */
export const projectRepos = async (token: string): Promise<{ found: FoundProjectRepo[]; complete: boolean }> => {
  const all = await listRepos(token, PAGES)
  const marked = all.filter((r) => r.topics.includes(PROJECT_TOPIC))
  const configs = await Promise.all(marked.map(async (repo) => readProjectConfig((await rootConfigText(token, repo.fullName)) ?? '')))
  return {
    found: marked.flatMap((repo, i) => {
      const config = configs[i]
      return config ? [{ repo, config }] : []
    }),
    complete: all.length < PAGES * 100,
  }
}
