// codegraph: tooling
// codegraph: fakes GitHub's API because a test cannot make or read repos on the real one; the repos behind it are real bare git repos in a folder, so clones and pushes are real
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { useMirrors } from '../src/modules/repo/index.js'

/** One organisation a fake person belongs to. */
export type FakeOrg = {
  login: string
  /** It has approved codegraph (OAuth App access restrictions). */
  approved?: boolean
  /** Its members may make repos in it. */
  membersMayMake?: boolean
  /** The person's role in it. */
  role?: 'admin' | 'member'
  members: string[]
}

type FakeRepo = { owner: string; name: string; private: boolean; topics: string[]; readers: string[] }

export type Call = { method: string; path: string; body: unknown }

const RESTRICTED = 'Although you appear to have the correct authorization credentials, the organization has enabled OAuth App access restrictions, meaning that data access to third-parties is limited.'

const run = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, env: { ...process.env, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 't@t' } }).trim()

/** A GitHub of our own: a folder of bare repos for git to clone and push to,
 *  and a fake of the API answering who is signed in by the token, as
 *  `token-of-<login>`. It is also what `useMirrors` points git at. */
export const aFakeGithub = (where: string, orgs: FakeOrg[] = []) => {
  const hub = join(where, 'github')
  mkdirSync(hub, { recursive: true })
  const repos: FakeRepo[] = []
  const calls: Call[] = []
  const refusing = new Map<string, { status: number; message: string }>()
  const pushesFail = new Set<string>()
  const folderOf = (owner: string, name: string): string => join(hub, owner, `${name}.git`)
  const orgNamed = (login: string): FakeOrg | undefined => orgs.find((o) => o.login === login)

  const canRead = (login: string, repo: FakeRepo): boolean => {
    if (repo.owner === login || repo.readers.includes(login)) return true
    const org = orgNamed(repo.owner)
    return Boolean(org && org.members.includes(login) && (org.approved !== false || !repo.private))
  }

  const rawRepo = (repo: FakeRepo) => ({
    full_name: `${repo.owner}/${repo.name}`,
    name: repo.name,
    owner: { login: repo.owner },
    default_branch: 'main',
    pushed_at: '2026-01-01T00:00:00Z',
    private: repo.private,
    topics: repo.topics,
    html_url: `https://github.com/${repo.owner}/${repo.name}`,
    clone_url: `https://github.com/${repo.owner}/${repo.name}.git`,
  })

  const hookPushes = (owner: string, name: string): void => {
    const hook = join(folderOf(owner, name), 'hooks', 'pre-receive')
    if (pushesFail.has(`${owner}/${name}`)) writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    else rmSync(hook, { force: true })
  }

  const make = (owner: string, name: string, isPrivate = true): FakeRepo => {
    const repo: FakeRepo = { owner, name, private: isPrivate, topics: [], readers: [] }
    mkdirSync(join(hub, owner), { recursive: true })
    run(join(hub, owner), 'init', '--bare', '--quiet', '--initial-branch=main', `${name}.git`)
    hookPushes(owner, name)
    repos.push(repo)
    return repo
  }

  const answer = (status: number, body: unknown): Response => new Response(status === 204 ? null : JSON.stringify(body), { status })

  const handle = (login: string, method: string, path: string, body: Record<string, unknown>): Response => {
    const refusal = refusing.get(`${method} ${path}`)
    if (refusal) return answer(refusal.status, { message: refusal.message })
    if (!login) return answer(401, { message: 'Bad credentials' })
    let m: RegExpMatchArray | null
    if (method === 'GET' && path === '/user') return answer(200, { login, id: login.length, name: login, avatar_url: '' })
    if (method === 'GET' && path.startsWith('/user/repos')) {
      const page = Number(new URL(path, 'https://x').searchParams.get('page') ?? '1')
      return answer(200, repos.filter((r) => canRead(login, r)).slice((page - 1) * 100, page * 100).map(rawRepo))
    }
    if (method === 'GET' && path.startsWith('/user/memberships/orgs?'))
      return answer(200, orgs.filter((o) => o.members.includes(login)).map((o) => ({ state: 'active', role: o.role ?? 'member', organization: { login: o.login } })))
    if ((m = path.match(/^\/user\/memberships\/orgs\/([^/?]+)$/)) && method === 'GET') {
      const org = orgNamed(m[1] ?? '')
      if (!org || !org.members.includes(login)) return answer(404, { message: 'Not Found' })
      if (org.approved === false) return answer(403, { message: RESTRICTED })
      return answer(200, { state: 'active', role: org.role ?? 'member', organization: { login: org.login } })
    }
    if ((m = path.match(/^\/orgs\/([^/?]+)$/)) && method === 'GET') {
      const org = orgNamed(m[1] ?? '')
      if (!org) return answer(404, { message: 'Not Found' })
      return answer(200, { login: org.login, members_can_create_repositories: org.membersMayMake !== false })
    }
    const made = (owner: string): Response => {
      const name = String(body['name'] ?? '')
      if (repos.some((r) => r.owner === owner && r.name.toLowerCase() === name.toLowerCase()))
        return answer(422, { message: 'Repository creation failed.', errors: [{ resource: 'Repository', field: 'name', message: 'name already exists on this account' }] })
      return answer(201, rawRepo(make(owner, name, body['private'] !== false)))
    }
    if (method === 'POST' && path === '/user/repos') return made(login)
    if ((m = path.match(/^\/orgs\/([^/]+)\/repos$/)) && method === 'POST') {
      const org = orgNamed(m[1] ?? '')
      if (!org || !org.members.includes(login)) return answer(404, { message: 'Not Found' })
      if (org.approved === false) return answer(403, { message: RESTRICTED })
      if (org.membersMayMake === false && org.role !== 'admin') return answer(403, { message: 'You need admin access to the organization before adding a repository to it.' })
      return made(org.login)
    }
    const repoAt = (owner: string, name: string): FakeRepo | undefined => repos.find((r) => r.owner === owner && r.name === name && canRead(login, r))
    if ((m = path.match(/^\/repos\/([^/]+)\/([^/?]+)$/)) && method === 'GET') {
      const repo = repoAt(m[1] ?? '', m[2] ?? '')
      return repo ? answer(200, rawRepo(repo)) : answer(404, { message: 'Not Found' })
    }
    if ((m = path.match(/^\/repos\/([^/]+)\/([^/]+)\/topics$/)) && method === 'PUT') {
      const repo = repoAt(m[1] ?? '', m[2] ?? '')
      if (!repo) return answer(404, { message: 'Not Found' })
      repo.topics = (body['names'] as string[]) ?? []
      return answer(200, { names: repo.topics })
    }
    if ((m = path.match(/^\/repos\/([^/]+)\/([^/]+)\/contents\/([^?]+)/)) && method === 'GET') {
      const repo = repoAt(m[1] ?? '', m[2] ?? '')
      if (!repo) return answer(404, { message: 'Not Found' })
      let text = ''
      try {
        text = run(folderOf(repo.owner, repo.name), 'show', `HEAD:${m[3]}`)
      } catch {
        return answer(404, { message: 'Not Found' })
      }
      return answer(200, { encoding: 'base64', content: Buffer.from(text).toString('base64') })
    }
    return answer(404, { message: 'Not Found' })
  }

  /** One request to the API, as it came: who asks is read from the token. */
  const asked = (method: string, path: string, text: string, auth: string): Response => {
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {}
    calls.push({ method, path, body })
    return handle(auth.replace(/^Bearer token-of-/, '').replace(/^Bearer .*/, ''), method, path, body)
  }

  const fake = {
    hub,
    calls,
    /** Points git at this GitHub and stubs the API. */
    open: (home: string): void => {
      useMirrors(home, hub)
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit = {}) =>
          asked((init.method ?? 'GET').toUpperCase(), String(url).replace('https://api.github.com', ''), init.body ? String(init.body) : '', new Headers(init.headers).get('authorization') ?? ''),
        ),
      )
    },
    /** Answers the API over http on this computer, for the real app in its own
     *  window, which a stubbed fetch cannot reach: hand its address to the app
     *  as CODEGRAPH_GITHUB_API and `hub` as CODEGRAPH_GITHUB_HOST. */
    serve: async (): Promise<{ api: string; close: () => void }> => {
      const server = createServer((request, response) => {
        let text = ''
        request.on('data', (piece: Buffer) => (text += piece.toString('utf8')))
        request.on('end', () => {
          const answer = asked((request.method ?? 'GET').toUpperCase(), request.url ?? '/', text, request.headers.authorization ?? '')
          void answer.text().then((said) => {
            response.writeHead(answer.status, { 'content-type': 'application/json' })
            response.end(said)
          })
        })
      })
      await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
      const at = server.address()
      return { api: `http://127.0.0.1:${typeof at === 'object' && at ? at.port : 0}`, close: () => server.close() }
    },
    /** A repo already on GitHub, with these files in one commit. */
    aRepo: (fullName: string, files: Record<string, string>, { topics = [] as string[], readers = [] as string[], isPrivate = true } = {}): void => {
      const [owner = '', name = ''] = fullName.split('/')
      const repo = make(owner, name, isPrivate)
      repo.topics = topics
      repo.readers = readers
      const work = mkdtempSync(join(tmpdir(), 'codegraph-seed-'))
      run(work, 'init', '--quiet', '--initial-branch=main')
      for (const [file, text] of Object.entries(files)) {
        mkdirSync(join(work, file, '..'), { recursive: true })
        writeFileSync(join(work, file), text)
      }
      run(work, 'add', '-A')
      run(work, 'commit', '--quiet', '-m', 'seed')
      run(work, 'push', '--quiet', folderOf(owner, name), 'main')
      rmSync(work, { recursive: true, force: true })
    },
    /** Many empty repos in one account, with no history: GitHub as a busy person sees it. */
    lotsOfRepos: (owner: string, count: number): void => {
      for (let i = 0; i < count; i++) repos.push({ owner, name: `repo-${i}`, private: true, topics: [], readers: [] })
    },
    has: (fullName: string): boolean => repos.some((r) => `${r.owner}/${r.name}` === fullName),
    repo: (fullName: string) => repos.find((r) => `${r.owner}/${r.name}` === fullName),
    /** Lets someone else read a repo, as a collaborator would. */
    letRead: (fullName: string, login: string): void => {
      repos.find((r) => `${r.owner}/${r.name}` === fullName)?.readers.push(login)
    },
    /** Renames a repo, as someone might on github.com. */
    rename: (fullName: string, to: string): void => {
      const repo = repos.find((r) => `${r.owner}/${r.name}` === fullName)
      if (!repo) return
      renameSync(folderOf(repo.owner, repo.name), folderOf(repo.owner, to))
      repo.name = to
    },
    /** Every commit on a repo's main line, oldest first. */
    commits: (fullName: string): string[] => {
      const [owner = '', name = ''] = fullName.split('/')
      const folder = folderOf(owner, name)
      if (!existsSync(folder)) return []
      try {
        return run(folder, 'log', '--reverse', '--format=%s', 'main').split('\n').filter(Boolean)
      } catch {
        return []
      }
    },
    /** A file on a repo's main line, '' when there is none. */
    file: (fullName: string, file: string): string => {
      const [owner = '', name = ''] = fullName.split('/')
      try {
        return run(folderOf(owner, name), 'show', `main:${file}`)
      } catch {
        return ''
      }
    },
    /** Every file on a repo's main line. */
    files: (fullName: string): string[] => {
      const [owner = '', name = ''] = fullName.split('/')
      try {
        return run(folderOf(owner, name), 'ls-tree', '-r', '--name-only', 'main').split('\n').filter(Boolean)
      } catch {
        return []
      }
    },
    /** Makes GitHub answer one request with a refusal until told otherwise. */
    refuse: (method: string, path: string, status: number, message: string): void => {
      refusing.set(`${method} ${path}`, { status, message })
    },
    stopRefusing: (): void => refusing.clear(),
    /** Every push to a repo fails until told otherwise, as a dropped
     *  connection would, whether it is made yet or not. */
    failPushesTo: (fullName: string, failing = true): void => {
      if (failing) pushesFail.add(fullName)
      else pushesFail.delete(fullName)
      const [owner = '', name = ''] = fullName.split('/')
      if (existsSync(folderOf(owner, name))) hookPushes(owner, name)
    },
  }
  return fake
}

export type FakeGithub = ReturnType<typeof aFakeGithub>
