// codegraph: tooling
// CG-13's user stories, filmed in the real app against a GitHub of our own:
// a project's own repo, made where the person says when the project is made.
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, expect, test } from 'vitest'
import { aFakeGithub, type FakeGithub, type FakeOrg } from '../fake-github.js'
import { git } from '../yard.js'
import { about, film, type Stage } from './film.js'

const TICKET = 'CG-13'

beforeAll(() => {
  about(TICKET, {
    title: 'A project gets its own repo on GitHub',
    standIns: [
      'GitHub. Its API is a stand-in running on this computer, and its repos are real git repos in a folder. Every clone and push in these films is real git.',
      'Signing in. A made-up token is pasted into the GitHub window; the real app would send you to github.com to type a code.',
      'The online side. A folder on this computer stands in for Firebase, so the app behaves as it ships.',
      'The people. Mara and Sam are made up, each with a computer that is an empty folder.',
    ],
    notTried: [
      'Real github.com. How GitHub words a refusal, and how an organisation that has not approved codegraph really answers, are copied from its docs, not seen.',
      'The Mac and Linux apps. These films are of the Windows app.',
      'The real online side, Firebase. No test or film ever reaches it.',
      'A repo renamed on github.com still being the same project. The tests cover it; no film does.',
    ],
    found: [
      'Fixed: a refused repo name showed “That did not work. Try again.” and left a half-made folder. Inside the app on Windows, deleting any git folder failed, because git marks its files read-only. The tests run outside the app and never saw it. Story 5 shows it working.',
      'Fixed: a project made within a minute of signing in did not show in the list. The app trusted a list of GitHub repos read before the project existed.',
      'Fixed: no button pushed a project to GitHub later. “Put online” now makes the project’s GitHub repo and pushes, and after a failed push the project offers “Try again” (stories 7 and 9).',
      'Fixed: signed out, the app showed no New project button. Now a project can be made on this computer with nobody signed in (story 1).',
      'Fixed: on a teammate’s computer the project read “Only on this computer · Put online”. It now reads “On GitHub” with its repo (story 6).',
    ],
  })
})

type Yard = { path: string; github: FakeGithub; env: Record<string, string>; alone: Record<string, string>; computer: (name: string) => string; close: () => void }

const yards: Yard[] = []

/** A GitHub of our own with these organisations, and computers to open the app on. */
const aYard = async (orgs: FakeOrg[] = []): Promise<Yard> => {
  const path = mkdtempSync(join(tmpdir(), 'codegraph-story-'))
  const github = aFakeGithub(path, orgs)
  const served = await github.serve()
  // An empty client id makes the app take a pasted token, as it does before a GitHub app is set up.
  const toGithub = { CODEGRAPH_GITHUB_HOST: github.hub, CODEGRAPH_GITHUB_API: served.api, CODEGRAPH_GITHUB_CLIENT_ID: '' }
  const yard: Yard = {
    path,
    github,
    // As the app ships: with an online side, here a folder standing in for Firebase.
    env: { ...toGithub, CODEGRAPH_CLOUD_FOLDER: join(path, 'online-side') },
    // With no online side at all, which is the only way the app lets a person work signed out today.
    alone: { ...toGithub, CODEGRAPH_CLOUD: 'off' },
    computer: (name) => {
      const home = join(path, name)
      mkdirSync(home, { recursive: true })
      return home
    },
    close: () => {
      served.close()
      rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    },
  }
  yards.push(yard)
  return yard
}

afterEach(() => {
  for (const yard of yards.splice(0)) yard.close()
})

/** The projects a computer keeps, as its own file says. */
const kept = (home: string): { id: string; name: string; projectRepo?: { path: string; remote: string; pushed: boolean } }[] => {
  const file = join(home, 'projects.json')
  if (!existsSync(file)) return []
  const read = JSON.parse(readFileSync(file, 'utf8')) as unknown
  return (Array.isArray(read) ? read : ((read as { projects?: unknown[] }).projects ?? [])) as ReturnType<typeof kept>
}

const signIn = async (stage: Stage, login: string): Promise<void> => {
  const { page } = stage
  await stage.say(`${login[0]?.toUpperCase()}${login.slice(1)} signs in to GitHub`)
  await stage.click(page.getByRole('button', { name: 'Sign in with GitHub' }).first())
  const window = page.getByRole('dialog', { name: 'GitHub' })
  await stage.type(window.getByLabel('GitHub personal access token'), `token-of-${login}`)
  await stage.click(window.getByRole('button', { name: 'Sign in' }))
  // The window closes by itself, and the page says who is signed in.
  await stage.see(page.locator('.me-chip', { hasText: login }))
}

const sheet = (stage: Stage) => stage.page.getByRole('dialog', { name: 'New project' })

const startProject = async (stage: Stage, name: string): Promise<void> => {
  await stage.click(stage.page.getByRole('button', { name: 'New project' }).first())
  await stage.type(sheet(stage).getByLabel('What is it called?'), name)
}

const row = (stage: Stage, login: string) => sheet(stage).locator('label.ds-choice', { hasText: login })

test('signed out, a project is made on this computer only', async () => {
  const yard = await aYard()
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '1',
      name: 'Signed out, a project is made on this computer only',
      says: 'I have not signed in to GitHub. I can still make a project and start work; it stays on my computer until I choose otherwise.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer, signed out', home, yard.env)
      await stage.say('Mara has not signed in. The app asks her to, but she can make a project anyway.')
      await stage.see(stage.page.getByText('Or make one on this computer now'))
      await stage.picture('The projects page, signed out')
      await startProject(stage, 'Atlas')
      await stage.say('The sheet says where it will be kept, and offers sign-in')
      await stage.see(sheet(stage).getByText('It’ll be on this computer only.'))
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it here' }))
      await stage.say('Atlas is in her list, marked as on this computer only')
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))
      await stage.see(stage.page.getByRole('button', { name: 'Only on this computer · Put online' }))

      const [atlas] = kept(home)
      await check('GitHub was never asked to make a repo', yard.github.calls.every((call) => call.method === 'GET'))
      await check('The project has a repo of its own on this computer, with one commit', Boolean(atlas?.projectRepo && git(atlas.projectRepo.path, 'rev-list', '--count', 'HEAD') === '1'))
      await check('That commit holds a config naming the project', Boolean(atlas?.projectRepo && git(atlas.projectRepo.path, 'show', 'HEAD:codegraph.config.json').includes('"Atlas"')))
    },
  )
})

test('signed in, the repo goes in an organisation', async () => {
  const yard = await aYard([{ login: 'acme', members: ['mara', 'sam'] }])
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '2',
      name: 'Signed in, its repo is made in my organisation',
      says: 'Signed in, making a project asks where its repo goes. My organisations come first, and the project is private there with one click.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await signIn(stage, 'mara')
      await stage.say('She makes a project. The sheet asks GitHub where its repo can go.')
      await startProject(stage, 'Atlas')
      await stage.say('Her organisation, acme, is first and already picked. The repo name is filled in.')
      await stage.see(row(stage, 'acme'))
      const order = await sheet(stage).locator('label.ds-choice .ds-choice-name').allInnerTexts()
      const picked = await row(stage, 'acme').locator('input').isChecked()
      await stage.see(sheet(stage).getByText('A private repo,'))
      await stage.picture('The sheet, signed in')
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it', exact: true }))
      await stage.say('Atlas is in her list, and its card names its repo on GitHub')
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))
      await stage.see(stage.page.getByText('On GitHub · acme/atlas-project'))

      await check('The sheet listed acme before her own account, with acme picked', order[0] === 'acme' && order[1] === 'mara' && picked)
      const repo = yard.github.repo('acme/atlas-project')
      await check('GitHub has the repo acme/atlas-project', Boolean(repo))
      await check('It is private', repo?.private === true)
      await check('It carries the topic codegraph-project, which is how codegraph finds it', Boolean(repo?.topics.includes('codegraph-project')))
      await check('The project’s first commit was pushed to it', yard.github.commits('acme/atlas-project').length === 1)
      await check('Its config on GitHub names the project', yard.github.file('acme/atlas-project', 'codegraph.config.json').includes('"Atlas"'))
    },
  )
})

test('signed in, the repo goes in my own account under my own name for it', async () => {
  const yard = await aYard([{ login: 'acme', members: ['mara'] }])
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '3',
      name: 'I pick my own account and my own repo name',
      says: 'I can put the repo in my own account instead of an organisation, and call it what I like.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await signIn(stage, 'mara')
      await startProject(stage, 'Atlas')
      await stage.say('She picks her own account instead of acme')
      await stage.click(row(stage, 'mara'))
      await stage.say('And gives the repo her own name')
      await stage.type(sheet(stage).getByLabel('Repo name'), 'atlas-notes')
      await stage.see(sheet(stage).getByText('mara/atlas-notes'))
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it', exact: true }))
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))

      await check('GitHub has the repo mara/atlas-notes, private and marked as a project repo', Boolean(yard.github.repo('mara/atlas-notes')?.private && yard.github.repo('mara/atlas-notes')?.topics.includes('codegraph-project')))
      await check('Nothing was made in acme', !yard.github.has('acme/atlas-project') && !yard.github.has('acme/atlas-notes'))
    },
  )
})

test('an organisation that cannot take the repo says why', async () => {
  const yard = await aYard([
    { login: 'locked-corp', members: ['mara'], approved: false },
    { login: 'tight-team', members: ['mara'], membersMayMake: false },
  ])
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '4',
      name: 'An organisation that can’t take the repo says why',
      says: 'When an organisation has not approved codegraph, or does not let members make repos, I see that before I try, with a way to ask.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await signIn(stage, 'mara')
      await startProject(stage, 'Atlas')
      await stage.say('locked-corp has not approved codegraph. The row says so and offers to ask.')
      await stage.see(row(stage, 'locked-corp').getByText('Not approved for codegraph.'))
      await stage.page.mouse.move(...(await middleOf(stage, row(stage, 'locked-corp'))), { steps: 20 })
      await stage.rest(1200)
      await stage.say('tight-team does not let members make repos')
      await stage.see(row(stage, 'tight-team').getByText('Members can’t make repos here.'))
      await stage.page.mouse.move(...(await middleOf(stage, row(stage, 'tight-team'))), { steps: 12 })
      await stage.rest(1200)
      await stage.say('Neither can be picked, so her own account is picked for her')
      const off = (await row(stage, 'locked-corp').locator('input').isDisabled()) && (await row(stage, 'tight-team').locator('input').isDisabled())
      const asks = await row(stage, 'locked-corp').getByText('Ask for it').count()
      await stage.picture('Organisations that cannot take the repo')
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it', exact: true }))
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))

      await check('Both organisation rows were switched off, and locked-corp’s offered “Ask for it”', off && asks === 1)
      await check('The repo went to her own account, mara/atlas-project', yard.github.has('mara/atlas-project'))
      await check('No repo was asked for in either organisation', yard.github.calls.every((call) => !(call.method === 'POST' && call.path.startsWith('/orgs/'))))
    },
  )
})

const middleOf = async (stage: Stage, what: ReturnType<typeof row>): Promise<[number, number]> => {
  const box = await what.boundingBox()
  if (!box) throw new Error('nothing to point at')
  return [box.x + box.width / 2, box.y + box.height / 2]
}

test('a name GitHub already has is refused and nothing is left behind', async () => {
  const yard = await aYard()
  yard.github.aRepo('mara/atlas-project', { 'README.md': 'Something else entirely.\n' })
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '5',
      name: 'A taken repo name is refused, and nothing is left behind',
      says: 'If GitHub will not make the repo, I am told why in the sheet, I can fix it there, and no half-made project is left on my computer.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await signIn(stage, 'mara')
      await stage.say('Mara already has a repo called atlas-project. She makes a project called Atlas.')
      await startProject(stage, 'Atlas')
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it', exact: true }))
      await stage.say('GitHub refuses. The sheet stays open and says why.')
      await stage.see(sheet(stage).getByRole('alert'))
      await stage.picture('GitHub’s refusal')
      const refusal = (await sheet(stage).getByRole('alert').innerText()).trim()
      await check(`The sheet said: “${refusal}”`, refusal.length > 0)
      await check('No project was kept on this computer', kept(home).length === 0)
      await check('No project repo folder was left behind', !existsSync(join(home, 'project-repos')) || readdirSync(join(home, 'project-repos')).length === 0)

      await stage.say('She changes the repo name and tries again')
      await stage.type(sheet(stage).getByLabel('Repo name'), 'atlas-two')
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it', exact: true }))
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))
      await check('The second try made mara/atlas-two', yard.github.has('mara/atlas-two'))
      await check('The repo she already had was not touched', yard.github.commits('mara/atlas-project').join() === 'seed')
    },
  )
})

test('someone else in the organisation sees the project', async () => {
  const yard = await aYard([{ login: 'acme', members: ['mara', 'sam'] }])
  const maras = yard.computer('mara')
  const sams = yard.computer('sam')
  await film(
    {
      ticket: TICKET,
      id: '6',
      name: 'A teammate sees the project on their own computer',
      says: 'Once my project’s repo is on GitHub, anyone GitHub lets read it sees the project in their list when they sign in. Nobody invites anybody.',
    },
    async ({ open, check }) => {
      const mara = await open('Mara’s computer', maras, yard.env)
      await signIn(mara, 'mara')
      await mara.say('Mara makes Atlas in acme, where Sam is also a member')
      await startProject(mara, 'Atlas')
      await mara.click(sheet(mara).getByRole('button', { name: 'Make it', exact: true }))
      await mara.see(mara.page.getByRole('button', { name: 'Open Atlas' }))

      await check('Sam’s computer starts with no projects', kept(sams).length === 0)
      const sam = await open('Sam’s computer, a different one', sams, yard.env)
      await sam.say('Sam’s computer is new. He has to sign in to see anything.')
      await sam.see(sam.page.getByText('Sign in to see your projects'))
      await signIn(sam, 'sam')
      await sam.say('Atlas shows up: GitHub lets Sam read its repo')
      await sam.see(sam.page.getByRole('button', { name: 'Open Atlas' }))
      await sam.see(sam.page.getByText('On GitHub · acme/atlas-project'))
      await sam.picture('Sam’s list')
      await check('Sam’s card does not call it “only on this computer”, and he is not offered to put it online', (await sam.page.getByText('Only on this computer').count()) === 0 && (await sam.page.getByRole('dialog', { name: 'Put your projects online?' }).count()) === 0)
      await check('Nobody added Sam to the repo: he reads it only as a member of acme', yard.github.repo('acme/atlas-project')?.readers.length === 0)
    },
  )
})

test('a push that fails keeps the project and says so', async () => {
  const yard = await aYard()
  yard.github.failPushesTo('mara/atlas-project')
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '7',
      name: 'GitHub makes the repo but the push fails, and I try again',
      says: 'If the connection drops after GitHub made the repo, my project is kept, I am told what happened, and trying again finishes the job in the same repo.',
      standIns: ['The dropped connection: the stand-in GitHub turns every push to this repo away.'],
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await signIn(stage, 'mara')
      await stage.say('The connection will drop just after GitHub makes the repo')
      await startProject(stage, 'Atlas')
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it', exact: true }))
      await stage.say('Atlas is kept, and a note says what happened')
      await stage.see(stage.page.locator('.projects-note'))
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))
      await stage.picture('The note after a failed push')
      const note = (await stage.page.locator('.projects-note').innerText()).replace('Dismiss', '').trim()
      await check(`The note said: “${note}”`, note.includes('mara/atlas-project'))
      await check('The project is kept on this computer, remembering the repo GitHub made', kept(home)[0]?.projectRepo?.remote === 'mara/atlas-project' && kept(home)[0]?.projectRepo?.pushed === false)
      await check('GitHub has the empty repo, made once', yard.github.has('mara/atlas-project') && yard.github.commits('mara/atlas-project').length === 0)

      yard.github.failPushesTo('mara/atlas-project', false)
      await stage.say('The connection is back. The card offers to try again.')
      await stage.click(stage.page.getByRole('button', { name: 'Not on GitHub yet · Try again' }))
      await stage.say('This time the push lands, and the card names its repo')
      await stage.see(stage.page.getByText('On GitHub · mara/atlas-project'))
      await check('The project’s first commit is now on GitHub', yard.github.commits('mara/atlas-project').length === 1)
      await check('GitHub was asked to make a repo only once', yard.github.calls.filter((call) => call.method === 'POST').length === 1)
    },
  )
})

test('a first loose sketch gets a private repo of my own', async () => {
  const yard = await aYard([{ login: 'acme', members: ['mara'] }])
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '8',
      name: 'My first loose sketch gets a private repo of my own',
      says: 'A sketch outside any project is kept in a private repo in my own account, made the first time I need it. It never shows up as a project.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await signIn(stage, 'mara')
      await stage.say('Mara opens My sketches and starts one, outside any project')
      await stage.click(stage.page.getByRole('tab', { name: 'My sketches' }))
      await stage.click(stage.page.getByRole('button', { name: 'New sketch' }).first())
      await stage.rest(2500)
      await stage.picture('The new loose sketch')

      await expect.poll(() => yard.github.commits('mara/codegraph-sketches').length, { timeout: 20_000 }).toBe(1)
      const repo = yard.github.repo('mara/codegraph-sketches')
      await check('GitHub has mara/codegraph-sketches, in her own account, not acme', Boolean(repo) && !yard.github.has('acme/codegraph-sketches'))
      await check('It is private', repo?.private === true)
      await check('It is not marked as a project repo', !repo?.topics.includes('codegraph-project'))
      await check('The sketch is in its first commit', yard.github.files('mara/codegraph-sketches').some((file) => /^sketches\/.+\.json$/.test(file)))

      await stage.say('Back on Projects, the sketches repo is not listed as a project')
      await stage.page.evaluate(() => (window.location.hash = '#'))
      await stage.click(stage.page.getByRole('button', { name: 'Check GitHub again' }))
      await stage.see(stage.page.getByText('No projects yet', { exact: true }))
    },
  )
})

test('a project made signed out goes online once I sign in', async () => {
  const yard = await aYard([{ login: 'acme', members: ['mara'] }])
  const home = yard.computer('mara')
  await film(
    {
      ticket: TICKET,
      id: '9',
      name: 'A project made signed out goes online when I sign in',
      says: 'Work I started on my own computer is not stuck there. When I sign in I can put the project online: it gets its GitHub repo, and everything I did goes with it.',
    },
    async ({ open, check }) => {
      const stage = await open('Mara’s computer', home, yard.env)
      await stage.say('Signed out, Mara makes Atlas on her computer')
      await startProject(stage, 'Atlas')
      await stage.click(sheet(stage).getByRole('button', { name: 'Make it here' }))
      await stage.see(stage.page.getByRole('button', { name: 'Open Atlas' }))
      const before = kept(home)[0]

      await signIn(stage, 'mara')
      await stage.say('Signed in, she is offered to put it online')
      const offer = stage.page.getByRole('dialog', { name: 'Put your projects online?' })
      await stage.see(offer)
      await stage.click(offer.getByRole('button', { name: 'Put online' }))
      const putting = stage.page.getByRole('dialog', { name: 'Put Atlas online' })
      await stage.say('She is asked where its repo goes, as when making a project signed in')
      await stage.see(putting.locator('label.ds-choice', { hasText: 'acme' }))
      await stage.picture('Putting a project online')
      await stage.click(putting.getByRole('button', { name: 'Put online' }))
      await stage.say('Atlas is on GitHub, in acme')
      await stage.see(stage.page.getByText('On GitHub · acme/atlas-project'))

      const repo = yard.github.repo('acme/atlas-project')
      await check('GitHub has acme/atlas-project, private and marked as a project repo', Boolean(repo?.private && repo.topics.includes('codegraph-project')))
      await check('The commit made while signed out was pushed to it', yard.github.commits('acme/atlas-project').join() === 'Start the Atlas project')
      await check('It is the same project: its id did not change', Boolean(before?.id) && kept(home).length === 1 && kept(home)[0]?.id === before?.id)
    },
  )
})
