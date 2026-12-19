// codegraph: tooling
// The page a person watches a ticket's filmed stories on: what passed at the
// top, then each story with its film, what was checked behind the screen and
// what stood in for the real thing. One file, opened from disk or published.
import type { Told } from './film.js'

/** What is said about a ticket's proof as a whole. */
export type About = {
  title: string
  /** What stood in for the real thing in every story. */
  standIns: string[]
  /** What the films do not cover, said plainly. */
  notTried: string[]
  /** What filming turned up that a person should know. */
  found: string[]
}

const safe = (words: string): string => words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const list = (items: string[]): string => `<ul>${items.map((item) => `<li>${safe(item)}</li>`).join('')}</ul>`

const STYLE = `
:root {
  /* One column of stories, each a film beside what it proves. */
  --paper: #f4f5f1; --card: #ffffff; --ink: #161b22; --soft: #5b6470; --line: #d9dcd3;
  --mark: #2f5bd0; --good: #1c7c4a; --good-wash: #e2f3e9; --bad: #b3261e; --bad-wash: #fbe6e4;
  --display: 'Fraunces', Georgia, serif; --body: 'IBM Plex Sans', system-ui, sans-serif;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --paper: #12151a; --card: #1a1f27; --ink: #e9ecf1; --soft: #9aa4b2; --line: #2c333e;
  --mark: #8fb0ff; --good: #6fd29b; --good-wash: #16301f; --bad: #ff8f86; --bad-wash: #3a1917; color-scheme: dark; } }
:root[data-theme="dark"] {
  --paper: #12151a; --card: #1a1f27; --ink: #e9ecf1; --soft: #9aa4b2; --line: #2c333e;
  --mark: #8fb0ff; --good: #6fd29b; --good-wash: #16301f; --bad: #ff8f86; --bad-wash: #3a1917; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 var(--body); }
main { max-width: 1060px; margin: 0 auto; padding: 36px 20px 80px; display: grid; gap: 28px; }
h1 { font: 600 34px/1.15 var(--display); margin: 0; text-wrap: balance; }
h2 { font: 600 22px/1.25 var(--display); margin: 0; text-wrap: balance; }
h3 { font: 600 12px/1.3 var(--body); letter-spacing: .08em; text-transform: uppercase; color: var(--soft); margin: 0 0 6px; }
p { margin: 0; } ul { margin: 0; padding-left: 20px; } li + li { margin-top: 4px; }
.ticket { font: 600 13px/1 var(--body); letter-spacing: .08em; color: var(--mark); }
.top { display: grid; gap: 14px; }
.tally { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 999px; font: 600 13px/1.4 var(--body); font-variant-numeric: tabular-nums; }
.pill.good { background: var(--good-wash); color: var(--good); } .pill.bad { background: var(--bad-wash); color: var(--bad); }
.contents { display: grid; gap: 6px; padding: 0; list-style: none; }
.contents a { color: inherit; text-decoration: none; display: flex; gap: 10px; align-items: baseline; }
.contents a:hover span:last-child, .contents a:focus-visible span:last-child { text-decoration: underline; }
.notes { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
.note, .story { background: var(--card); border: 1px solid var(--line); border-radius: 10px; }
.note { padding: 16px 18px; font-size: 15px; }
.story { padding: 22px; display: grid; gap: 16px; border-left: 5px solid var(--good); }
.story.failed { border-left-color: var(--bad); }
.story-head { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.says { color: var(--soft); max-width: 65ch; }
.clip { display: grid; gap: 6px; }
.clip-of { font: 600 13px/1.3 var(--body); color: var(--soft); }
video, img { width: 100%; max-width: 100%; height: auto; border-radius: 6px; border: 1px solid var(--line); background: #11131a; display: block; }
.behind { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px; font-size: 15px; }
.problem { background: var(--bad-wash); color: var(--bad); padding: 10px 14px; border-radius: 6px; font-weight: 600; }
a:focus-visible, video:focus-visible { outline: 2px solid var(--mark); outline-offset: 2px; }
`

const storyBlock = (story: Told): string => `
<section class="story${story.passed ? '' : ' failed'}" id="story-${safe(story.id)}">
  <div class="story-head">
    <h2>${safe(story.name)}</h2>
    <span class="pill ${story.passed ? 'good' : 'bad'}">${story.passed ? '✓ Works' : '✗ Failed'}</span>
  </div>
  <p class="says">${safe(story.says)}</p>
  ${story.problem ? `<p class="problem">${safe(story.problem)}</p>` : ''}
  ${story.clips
    .map(
      (clip) => `<div class="clip">
    <div class="clip-of">${safe(clip.of)}</div>
    <video controls preload="metadata" playsinline src="${safe(clip.film)}"></video>
  </div>`,
    )
    .join('\n  ')}
  ${story.pictures
    .filter(() => !story.passed || story.clips.length === 0)
    .map((picture) => `<div class="clip"><div class="clip-of">${safe(picture.name)}</div><img alt="${safe(picture.name)}" src="${safe(picture.file)}"></div>`)
    .join('\n  ')}
  <div class="behind">
    ${story.checked.length ? `<div><h3>Checked behind the screen</h3>${list(story.checked)}</div>` : ''}
    ${story.standIns.length ? `<div><h3>Stand-ins in this story</h3>${list(story.standIns)}</div>` : ''}
  </div>
</section>`

/** The whole review page, as one html document. */
export const reviewPage = (ticket: string, about: About, stories: Told[]): string => {
  const passed = stories.filter((story) => story.passed).length
  const failed = stories.length - passed
  const title = `${ticket} story films`
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)}</title>
<meta name="claude:search" content="Films of the user stories for ticket ${safe(ticket)}, each recorded in the real codegraph app. A reviewer watches each film, reads what was checked behind the screen, and sees what stood in for the real thing and what was not tried.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=IBM+Plex+Sans:wght@400;600&display=swap">
<style>${STYLE}</style>
</head>
<body>
<main>
  <header class="top">
    <div class="ticket">${safe(ticket)} · FILMED IN THE REAL APP</div>
    <h1>${safe(about.title || title)}</h1>
    <div class="tally">
      <span class="pill good">${passed} of ${stories.length} stories work</span>
      ${failed ? `<span class="pill bad">${failed} failed</span>` : ''}
    </div>
    <ol class="contents">
      ${stories.map((story) => `<li><a href="#story-${safe(story.id)}"><span class="pill ${story.passed ? 'good' : 'bad'}">${story.passed ? '✓' : '✗'}</span><span>${safe(story.name)}</span></a></li>`).join('\n      ')}
    </ol>
  </header>
  <div class="notes">
    ${about.found.length ? `<div class="note"><h3>Found while filming</h3>${list(about.found)}</div>` : ''}
    ${about.standIns.length ? `<div class="note"><h3>What was a stand-in</h3>${list(about.standIns)}</div>` : ''}
    ${about.notTried.length ? `<div class="note"><h3>Not tried</h3>${list(about.notTried)}</div>` : ''}
  </div>
  ${stories.map(storyBlock).join('\n')}
</main>
</body>
</html>
`
}
