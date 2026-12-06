---
name: implement-from-description
description: Implement one passage from the author's description (the /** … */ comment above it) - fill in its title, texts, choices and logic, and with the @split flag implement it as several linked passages. Run as /implement-from-description <passage-id>.
argument-hint: <passage-id>
---

# Implement a passage from its description

The passage to implement: `$ARGUMENTS`

The argument is the passage's full id, `<ch>-<character>-<local>` (`village-thomas-forest`), sometimes written as
`@passage:<id>`. If it is missing or no such passage exists, ask the author for the id and stop.

The author has sketched the passage in the Visualizer's Draft mode: a description in plain words, and often its
choices and their targets. Your job is to turn that sketch into a finished passage.

## 1. Read

1. Load the `passages` skill first.
2. Read the passage file, `data/chapters/<ch>/<character>.passages/<local>.ts`.
3. Read its parents for context: `Grep` the chapter for the full id (`'village-thomas-forest'`) and read the
   passages that link, redirect or lead to it. The choice that leads here tells you what the player just did.
4. Read the passages it already points at (choice targets, redirects, `nextPassageId`), so the texts lead into
   them.

## 2. Keep

- **The description.** The `/** … */` comment above `export const <local>Passage` is the spec. Implement what it
  says and leave the comment exactly as it is.
- **The existing choices and targets.** Keep every choice, redirect and `nextPassageId` the author set, with its
  target. Fill in an empty choice `text`; reword a choice text only when the description asks for it.
- **`isReady`.** Never add or change it: the author sets it after checking the passage.
- **`image`.** Leave it as it is; pictures are a later step.
- **`type`.** It never changes. If the description asks for something the type can't do (several choices on a
  `linear` passage), implement what fits and tell the author.

## 3. Fill in

Write what the passage's type needs (the `passages` skill lists the fields):

- `title` and the body texts (`text` of every body item, or the `linear` `body`), in the story's voice; read a
  neighbouring passage of the same character to match it.
- The choice texts, as short actions the player picks.
- Costs, conditions, `execute` and `onFinish` only where the description asks for them. Each new function gets
  its one-sentence `/** … */` description, as the `passages` skill says.

## 4. Split: only when the description's first line is `@split`

```ts
/**
 * @split
 * Thomas wanders the forest: he can find berries, meet the herbalist, or get lost.
 */
export const forestPassage = (): TPassage<…> => ({ … });
```

The `@split` line is the author's flag, not part of the description. It means the note may be implemented as
several passages:

- `<id>` stays the entry point and keeps its id, so everything that links to it still works.
- Create the new passages for the **same character** in the same chapter, and register each one in
  `<ch>.passages.ts` (the union member, the import and the `Record` entry).
- Give each new passage a short `/** … */` description of its own part, written like the author's.
- Link the passages together with choices, redirects or `nextPassageId`, so every new passage is reachable from
  `<id>`. The targets the author already set stay targets of the passage that now leads there.
- New `screen` / `linear` passages get `image: ''`; leave `isReady` out.
- When you are done, remove the `@split` line from the entry passage's comment and keep the rest of the comment.

Without `@split`, never create new passages, except a target the description names explicitly and that doesn't
exist yet. Create such a target with only its description comment and the fields its type needs (empty texts,
`image: ''`), register it, and mention it so the author implements it later.

## 5. Report

End with a short summary: what you implemented, then every file you created or changed (story-relative paths).
Mention anything in the description you couldn't do.
