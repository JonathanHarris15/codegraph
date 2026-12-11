// codegraph: module design-system
// codegraph: front door Badge, Button, Card, Choice, Choices, Field, Lines, MarkdownField, Problem, Prose, Select, Sheet, ThemeSwitch, Tool, Waiting, wearTheme
// codegraph: ui block actions/Button
// codegraph: ui block actions/Tool
// codegraph: ui block actions/ThemeSwitch
// codegraph: ui block layout/Card
// codegraph: ui block layout/Sheet
// codegraph: ui block forms/Field
// codegraph: ui block forms/Lines
// codegraph: ui block forms/Select
// codegraph: ui block forms/Choices
// codegraph: ui block feedback/Badge
// codegraph: ui block feedback/Waiting
// codegraph: ui block feedback/Problem
import { Moon, Sun, X } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { whileWaiting } from './waiting.js'
import './theme.css'

/** A state a badge can carry. Every one of them shows a word too, so none of
 *  them leans on its colour. `warn` and `bad` are the old names for `waiting`
 *  and `problem`. */
type Tone = 'plain' | 'good' | 'waiting' | 'problem' | 'warn' | 'bad'

const toneNow: Record<Tone, string> = {
  plain: 'plain',
  good: 'good',
  waiting: 'waiting',
  problem: 'problem',
  warn: 'waiting',
  bad: 'problem',
}

/** A short word or two about a thing's state, set beside its name, like
 *  "needs setup" on a codebase or "Yours" on edited words. */
export const Badge = ({
  tone = 'plain',
  children,
}: {
  /**
   * What the state is.
   * plain: a fact, neither good nor bad
   * good: done, ready or in force
   * waiting: needs something before it is ready, like setup or an update
   * problem: something is wrong
   * warn: the old name for waiting
   * bad: the old name for problem
   */
  tone?: 'plain' | 'good' | 'waiting' | 'problem' | 'warn' | 'bad'
  /** The words it shows. Every tone shows words, so none leans on colour alone. */
  children: ReactNode
}) => {
  const now = toneNow[tone]
  return <span className={now === 'plain' ? 'ds-badge' : `ds-badge ds-badge--${now}`}>{children}</span>
}

/** A thing a person presses to do something, with words on it. */
export const Button = ({
  look = 'normal',
  onClick,
  disabled,
  title,
  label,
  children,
}: {
  /**
   * How much it stands out.
   * normal: most buttons
   * loud: the one main action on a sheet or page, like Save or Make it
   * bare: a quiet action beside others, like Cancel, or a row's small actions
   * danger: an action that throws something away for good, like Delete
   */
  look?: 'normal' | 'loud' | 'bare' | 'danger'
  /** What happens when it is pressed. */
  onClick?: () => void
  /** Greys it out and stops it being pressed, while it cannot be done yet. */
  disabled?: boolean
  /** A hint shown when the pointer rests on it. */
  title?: string
  /** What a screen reader calls it, where its words or icon do not say. */
  label?: string
  /** What it shows: its words, and an icon if it has one. */
  children: ReactNode
}) => (
  <button
    type="button"
    className={look === 'normal' ? 'ds-button' : `ds-button ds-button--${look}`}
    onClick={onClick}
    disabled={disabled}
    title={title}
    aria-label={label}
  >
    {children}
  </button>
)

/** A tool in the rail: a glyph with its name under it, never a bare icon.
 *  `on` is the tool in use, drawn in ink; `open` is a button whose panel is
 *  showing, drawn sunken, so a panel never reads as the tool in hand. */
export const Tool = ({
  name,
  on,
  open = false,
  hint,
  disabled = false,
  onPick,
  children,
}: {
  /** Its name, shown under the glyph. */
  name: string
  /** It is the tool in use, drawn in ink. */
  on: boolean
  /** Its panel is showing, drawn sunken. For tools that open a panel. */
  open?: boolean
  /** What it does and its key, shown when the pointer rests on it. */
  hint?: string
  /** Greys it out, where it cannot be used here. */
  disabled?: boolean
  /** What happens when it is picked. */
  onPick: () => void
  /** Its glyph. */
  children: ReactNode
}) => (
  <button
    type="button"
    className={on ? 'ds-tool ds-tool--on' : open ? 'ds-tool ds-tool--open' : 'ds-tool'}
    aria-pressed={on || open}
    title={hint}
    disabled={disabled}
    onClick={onPick}
  >
    {children}
    <span>{name}</span>
  </button>
)

/** A box that holds one thing, or one part of a page, apart from the rest. */
export const Card = ({
  quiet = false,
  children,
}: {
  /** Drawn with a dashed edge and no fill, for what sits second, like a history under the thing itself. */
  quiet?: boolean
  /** What it holds. */
  children: ReactNode
}) => <div className={quiet ? 'ds-card ds-card--quiet' : 'ds-card'}>{children}</div>

/** A one-line box a person types into, with its name above it. */
export const Field = ({
  label,
  value,
  placeholder,
  onChange,
  onEnter,
  password = false,
  focus = false,
  mono = false,
}: {
  /** Its name, shown above the box. */
  label: string
  /** What is typed in it now. */
  value: string
  /** Pale words shown while it is empty, as an example of what goes in. */
  placeholder?: string
  /** Hears each change as it is typed. */
  onChange: (value: string) => void
  /** What happens when Enter is pressed in it, usually the sheet's main action. */
  onEnter?: () => void
  /** Hides what is typed, for a token or a password. */
  password?: boolean
  /** Puts the cursor in it as soon as it shows. */
  focus?: boolean
  /** Shows what is typed in mono, for a name a computer reads, like a repo's. */
  mono?: boolean
}) => (
  <label className="ds-field">
    <span className="ds-label">{label}</span>
    <input
      className={mono ? 'ds-input ds-mono' : 'ds-input'}
      type={password ? 'password' : 'text'}
      value={value}
      autoFocus={focus}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && onEnter) onEnter()
      }}
    />
  </label>
)

/** A field for many lines of words a person writes and reads back, like what
 *  codegraph tells their agents. Mono where the words are markdown, so the
 *  shape of a list or a code block reads as it will be read. */
export const Lines = ({
  label,
  value,
  onChange,
  rows = 20,
  mono = false,
  readOnly = false,
}: {
  /** Its name, shown above the box. */
  label: string
  /** The words in it now. */
  value: string
  /** Hears each change as it is typed. Left out where it is only read. */
  onChange?: (value: string) => void
  /** How many lines tall it is. */
  rows?: number
  /** Shows the words in the fixed-width font, for Markdown. */
  mono?: boolean
  /** The words can be read and copied but not changed, like an old version. */
  readOnly?: boolean
}) => (
  <label className="ds-field">
    <span className="ds-label">{label}</span>
    <textarea
      className={mono ? 'ds-input ds-lines ds-lines--mono' : 'ds-input ds-lines'}
      value={value}
      rows={rows}
      readOnly={readOnly}
      spellCheck={false}
      onChange={(event) => onChange?.(event.target.value)}
    />
  </label>
)

/** A short, flat list of words to pick from. Where the list groups, or a row
 *  needs a second line, use a button and a panel instead. */
export const Select = ({
  label,
  value,
  options,
  onChange,
}: {
  /** Its name, shown above the list. */
  label: string
  /** The choice picked now. */
  value: string
  /** Every choice, in the order shown. */
  options: string[]
  /** Hears the new choice when one is picked. */
  onChange: (value: string) => void
}) => (
  <label className="ds-field">
    <span className="ds-label">{label}</span>
    <select
      className="ds-input"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  </label>
)

/** One of the rows of a Choices list. */
export type Choice = {
  /** What it hands back when picked. */
  value: string
  /** What it is called, if not its value. */
  name?: string
  /** A second line under its name, saying what picking it means or why it cannot be picked. */
  says?: ReactNode
  /** A word at the row's right, for what kind of thing it is. */
  tag?: string
  /** It is shown but cannot be picked; `says` should say why. */
  off?: boolean
}

/** Rows to pick one from, each with a second line under its name. For a short
 *  flat list of words, use a Select. */
export const Choices = ({
  label,
  value,
  choices,
  onChange,
}: {
  /** Its name, shown above the rows. */
  label: string
  /** The choice picked now. */
  value: string
  /** Every choice, in the order shown. */
  choices: Choice[]
  /** Hears the new choice when one is picked. */
  onChange: (value: string) => void
}) => {
  const group = useId()
  return (
    <div className="ds-field" role="radiogroup" aria-label={label}>
      <span className="ds-label">{label}</span>
      <div className="ds-choices">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={['ds-choice', choice.value === value ? 'ds-choice--on' : '', choice.off ? 'ds-choice--off' : ''].filter(Boolean).join(' ')}
          >
            <input
              type="radio"
              name={group}
              value={choice.value}
              checked={choice.value === value}
              disabled={choice.off}
              onChange={() => onChange(choice.value)}
            />
            <span className="ds-choice-words">
              <span className="ds-choice-name">{choice.name ?? choice.value}</span>
              {choice.says ? <span className="ds-choice-says">{choice.says}</span> : null}
            </span>
            {choice.tag ? <span className="ds-choice-tag">{choice.tag}</span> : null}
          </label>
        ))}
      </div>
    </div>
  )
}

/** A small window over the page. Given a way to close, Escape or a click
 *  outside it closes it, and it carries a title with a close button. */
export const Sheet = ({
  children,
  title,
  onClose,
  wide = false,
}: {
  /** What the sheet holds: its words, fields and buttons. */
  children: ReactNode
  /** Its heading. Without one it shows no head and no close button. */
  title?: string
  /** Closes it. Given one, Escape, a click outside and the close button close it. */
  onClose?: () => void
  /** Makes it wider, for a sheet with a lot in it, like the GitHub or agent window. */
  wide?: boolean
}) => {
  useEffect(() => {
    if (!onClose) return
    const keys = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [onClose])
  return (
    <div
      className="ds-veil"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div className={wide ? 'ds-sheet ds-sheet--wide' : 'ds-sheet'} role="dialog" aria-modal="true" aria-label={title}>
        {title ? (
          <div className="ds-sheet-head">
            <h2 className="ds-sheet-title">{title}</h2>
            {onClose ? (
              <button type="button" className="ds-sheet-close" aria-label="Close" onClick={onClose}>
                <X size={16} />
              </button>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  )
}

/** Something slow is going on and nothing has come back yet. It says what it
 *  is waiting on, keeps a bar moving so it never reads as stalled, counts the
 *  seconds once a person has started to wonder, and says plainly when it is
 *  taking a while. */
export const Waiting = ({
  what,
  slow,
}: {
  /** What it is waiting on, like "Reading the code…". */
  what: string
  /** Said once it has taken a while, to say nothing is stuck. */
  slow?: string
}) => {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const every = setInterval(() => setSeconds((so) => so + 1), 1000)
    return () => clearInterval(every)
  }, [])
  const said = whileWaiting(what, seconds, slow)
  return (
    <div className="ds-waiting">
      {/* The count is kept out of the live region, so a reader hears the words
          once instead of once a second. */}
      <div className="ds-waiting-what" role="status">
        <span>{said.what}</span>
        {said.count ? (
          <span className="ds-waiting-count" aria-hidden="true">
            {said.count}
          </span>
        ) : null}
      </div>
      <div className="ds-waiting-bar" aria-hidden="true">
        <span />
      </div>
      {said.slow ? (
        <div className="ds-waiting-slow" role="status">
          {said.slow}
        </div>
      ) : null}
    </div>
  )
}

/** Something did not work. It says what in a few plain words, in the problem
 *  tone but without shouting, and offers to try again when there is
 *  something to try. It sits where the thing that failed would have been. */
export const Problem = ({
  children,
  onRetry,
}: {
  /** What did not work, in a few plain words. */
  children: ReactNode
  /** Tries again. Given one, it shows a Try again button. */
  onRetry?: () => void
}) => (
  <div className="ds-problem-box" role="alert">
    <div className="ds-problem-words">{children}</div>
    {onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
  </div>
)

export const Rows = ({ children }: { children: ReactNode }) => (
  <div className="ds-rows">{children}</div>
)

export const Row = ({ children }: { children: ReactNode }) => <div className="ds-row">{children}</div>

const THEME_KEY = 'codegraph-theme'

/** The theme this computer last picked, put on the page before anything draws,
 *  so the window never flashes the other one. Light unless dark was picked. */
export const wearTheme = (): 'light' | 'dark' => {
  let picked: string | null = null
  try {
    picked = window.localStorage.getItem(THEME_KEY)
  } catch {
    picked = null
  }
  const theme = picked === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset['theme'] = theme
  return theme
}

/** Switches between the light and the dark theme, and remembers the pick. */
export const ThemeSwitch = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light',
  )
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="ds-button ds-button--bare ds-button--icon"
      aria-label={`Switch to the ${next} theme`}
      title={`Switch to the ${next} theme`}
      onClick={() => {
        document.documentElement.dataset['theme'] = next
        try {
          window.localStorage.setItem(THEME_KEY, next)
        } catch {
          // A theme that is not remembered is still worn for now.
        }
        setTheme(next)
      }}
    >
      {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  )
}
