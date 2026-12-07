# Issue tracker: Hermes Kanban

Tickets for this repo are cards on the Hermes Kanban board `hermes-factory-test-2`. GitHub holds the code and the pull requests; its Issues are not used. Use the `kanban_*` tools and pass `board: "hermes-factory-test-2"`.

## The spec

A spec is the file `docs/specs/<slug>.md`, committed on the branch `spec/<slug>`. That branch is the spec's **integration branch**: every card starts from it and is merged into it, and one pull request takes it to the default branch. Glossary and ADR changes from the grilling are committed there too. After the spec template's other sections, the file has a section **Decisions made without asking**: one line for each minor decision that Matt took, with the reason.

## When a skill says "publish to the issue tracker"

- **A spec**: write and commit the file above, then push the branch.
- **A ticket**: one `kanban_create` per ticket, blockers first, with:

  | Field | Value |
  | --- | --- |
  | `board` | `hermes-factory-test-2` |
  | `assignee` | `implementer-hermes-factory-test-2` |
  | `tenant` | `spec/<slug>` |
  | `parents` | the ids of the cards that block this one |
  | `workspace_kind` | `worktree` |
  | `skills` | `["implement", "tdd"]` |
  | `max_runtime_seconds` | `3600` |
  | `body` | the ticket template of `to-tickets`, without "Blocked by". "Parent" is the path of the spec file |

  The worker sees only the card, the spec and the code. Put every decision it needs in one of them.

Blocking edges are Kanban links (`parents`, or `kanban_link`). The dispatcher starts a card when every card that blocks it is `done`.

## When a skill says "fetch the relevant ticket"

Call `kanban_show` with the card id. The card's spec is the file that "Parent" names. `kanban_list` with `tenant: "spec/<slug>"` lists the cards of one spec.

## A card's life

1. The dispatcher opens a worktree in the project's sandbox, on the branch `wt/<card id>`, which starts from the integration branch.
2. The worker builds the ticket, reviews it, pushes the branch and calls `kanban_request_review`. It opens no pull request.
3. Matt merges the branch into the integration branch, calls `kanban_complete` and deletes the card's branch on GitHub. So `done` means merged, and the cards it blocked start from code that has it.

A worker that cannot go on calls `kanban_block` with its question. Matt answers in a comment and unblocks the card. A card that blocks twice for the same reason goes to `triage`, and Matt replaces it.

## Wayfinding operations

Used by `/wayfinder`. The map is `docs/specs/<effort>/map.md` on the branch `spec/<effort>`. Its child tickets are cards with the question in the body, `tenant: "spec/<effort>"` and `initial_status: "blocked"`, so that no worker takes them. Matt answers them with `kanban_comment` and `kanban_complete`, then adds the decision to the map.
