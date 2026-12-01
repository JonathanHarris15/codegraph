---
adr: 4
status: accepted
date: 2026-11-02
terms: [Sketch, Proposal, Canvas]
---
# 4. Agents are the ones people already use

## Context

Not recorded when the decision was made.

## Decision

codegraph does not run agents. A person's own agent — Claude Code, Codex, or
whatever comes next — reaches codegraph through its MCP server, which holds
every instruction an agent needs (setup included), and reports there which
card it is working on so the canvas can show it. The workflow is the person
saying to their agent: take this sketch, make it the proposal on this branch,
then build it.

## Alternatives

- **Run agents from inside the app:** Running an agent from inside the app would make "hand it off and walk away" easier, but it would tie codegraph to particular agents, need the person's API keys, and change code where nobody is watching.

## Evidence

Not recorded when the decision was made.

## Consequences

- **Good:** codegraph is tied to no particular agent and needs no API keys,
  and code changes where the person is watching.
- **Bad:** handing work off and walking away is harder than if the app ran the
  agent.

## Revisit when

Not recorded when the decision was made.
