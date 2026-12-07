# Triage labels

The skills speak in terms of five triage roles. Hermes Kanban has no labels, so each role is a state of the card.

| Role in mattpocock/skills | State on the board |
| --- | --- |
| `needs-triage` | Status `triage` |
| `needs-info` | Status `blocked`, with the question as the reason |
| `ready-for-agent` | Assigned to `implementer-hermes-factory-test-2`, status `ready`, or `todo` while another card blocks it |
| `ready-for-human` | Status `blocked`, with the reason "for Karolis: " and what they must do |
| `wontfix` | Archived, with the reason in a comment |

A card that `/to-tickets` creates is `ready-for-agent` as soon as it exists.
