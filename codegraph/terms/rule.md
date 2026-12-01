---
term: Rule
avoid: [constraint, policy, guardrail]
---
Something the code must keep to because an ADR says so: a component never
reaches another, only one component reaches a thing, only one module writes a
store. The check holds the code to it, and a broken rule names its ADR. A
repo's own rules only add to the ones every set-up repo shares, never loosen
them.
