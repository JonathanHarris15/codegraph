// codegraph: module who-is-here
// codegraph: front door AGENT_COLOR, agentsAsOthers, pathTo, togetherOn, useAgents, useFollowAgent, useLooking, useRoom
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RoomNow } from '../../modules/rooms/index.js' // codegraph: wire knows who is in the room now
import type { Together } from './map-canvas.js'
import type { Other } from './together-layer.js'

// codegraph: exception each member's cursor colour, picked in code from their id
const COLORS = ['#e5484d', '#3e63dd', '#30a46c', '#f76b15', '#8e4ec6', '#0091a8', '#d6409f', '#ad7f58']

/** The same colour for one member on every computer. */
export const colorOf = (id: string): string => COLORS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length]!

const EVERY_MS = 100

/** Where a member's cursor and hands are, as they tell the room. */
type Whereabouts = Parameters<Window['codegraph']['sayWhere']>[0]

/** What a room asks of the app. */
type RoomActs = Pick<Window['codegraph'], 'joinRoom' | 'sayWhere' | 'holdThings' | 'letGoOfThings'>

export type Person = { id: string; name: string; color: string; where: Whereabouts }

/** Being in a room with others: who is there, and what this member's hands and
 *  cursor tell them. With no room, there is nobody, and everything is free. */
export const useRoom = (room: string, me: string, act: RoomActs) => {
  const [now, setNow] = useState<RoomNow>({ people: [], held: {} })
  useEffect(() => {
    if (!room) return
    void act.joinRoom(room, setNow)
    return () => {
      void act.joinRoom('', () => undefined)
      setNow({ people: [], held: {} })
    }
  }, [room, act])

  const people = useMemo(
    (): Person[] =>
      now.people
        .filter((p) => p.member.id !== me)
        .map((p) => ({ id: p.member.id, name: p.member.name, color: colorOf(p.member.id), where: p.state as Whereabouts })),
    [now.people, me],
  )

  // What this member says is sent no more than ten times a second, and the last
  // of a burst is never lost.
  const said = useRef<Whereabouts>({})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sentAt = useRef(0)
  const say = useCallback((more: Whereabouts): void => {
    said.current = { ...said.current, ...more }
    if (timer.current) return
    const wait = Math.max(0, EVERY_MS - (Date.now() - sentAt.current))
    timer.current = setTimeout(() => {
      timer.current = null
      sentAt.current = Date.now()
      void act.sayWhere(said.current)
    }, wait)
  }, [act])
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
    },
    [],
  )

  // Holding and letting go happen strictly in order, so letting go of something
  // while the hold on it is still on its way cannot leave it held.
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const hold = useCallback((items: string[]): Promise<boolean> => {
    const asked = line.current.then(() => act.holdThings(items)).then((got) => got.ok)
    line.current = asked.catch(() => false)
    return asked
  }, [act])
  const letGo = useCallback((items?: string[]): void => {
    line.current = line.current.then(() => act.letGoOfThings(items)).catch(() => undefined)
  }, [act])

  return { people, held: now.held, say, hold, letGo }
}

/** What the canvas needs to know of a room, on one board: `board` names what is
 *  being looked at, so things held on another branch or sketch are no one's here.
 *  An empty board is private, so nothing there needs holding. */
export const togetherOn = ({
  board,
  room,
  me,
  others,
  onGo,
}: {
  board: string
  room: ReturnType<typeof useRoom>
  me: string
  others: Other[]
  onGo: (inside: string) => void
}): Together => {
  const prefix = `${board}|`
  const heldBy = new Map<string, string>()
  for (const [item, by] of Object.entries(room.held)) {
    if (by === me || !board || !item.startsWith(prefix)) continue
    heldBy.set(item.slice(prefix.length), room.people.find((p) => p.id === by)?.name ?? 'Someone')
  }
  return {
    others,
    heldBy,
    onCursor: (inside, x, y) => room.say({ inside, x, y }),
    onDragging: (moves) => room.say({ dragging: moves }),
    onHold: async (ids) => (board ? room.hold(ids.map((id) => prefix + id)) : true),
    onLetGo: (ids) => room.letGo(ids.map((id) => prefix + id)),
    onGo,
  }
}
