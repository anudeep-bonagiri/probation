# Proof it runs live

Newest last. Each entry is a real run of the sponsor's tech in this project.
- `hack prove -- <command>` runs the command with .env.local loaded and records what it printed.
- `hack prove --saw "what you saw"` records a run only a person can do: a camera on your face, a phone, a device.

## 2026-12-23 22:11 PASS command: `python3 spike/spike.py github`
Commit: no commit yet
Exit 0 in 6 s
```
repo: flutter/flutter
token: NOT set, reading as an anonymous caller (60 requests an hour)
  #199261: 8 events in 0.59s, close reason duplicate, duplicate target from event: None, from maintainer comment: #198588
  #199240: 6 events in 0.59s, close reason duplicate, duplicate target from event: None, from maintainer comment: #153577
  #199129: 3 events in 0.40s, close reason duplicate, duplicate target from event: None, from maintainer comment: #192304
  #199120: 5 events in 0.35s, close reason duplicate, duplicate target from event: None, from maintainer comment: #None
  #199286: 6 events in 0.38s, close reason None
  #199284: 6 events in 0.40s, close reason None
  #199274: 6 events in 0.42s, close reason None
  #199260: 8 events in 0.48s, close reason None
  #199256: 3 events in 0.38s, close reason None
  #199232: 6 events in 0.39s, close reason None
first real value after 2.06s, all 10 timelines in 5.84s
labeled events: 16, with label name and actor: 16 (by people: 16, by bots: 0)
closed events: 10, with actor: 10
duplicate issues: 4, close shows state_reason duplicate: 4
duplicate target carried by a timeline event: 0 of 4
duplicate target readable from the maintainer's comment before the close: 3 of 4
event kinds seen: assigned, closed, commented, cross-referenced, issue_type_added, labeled, mentioned, renamed, subscribed, unlabeled, unsubscribed
rate limit left: 28 of 60
GraphQL duplicateOf check skipped: GraphQL needs a token.
PASS: every label event names the label and the actor, and every duplicate close shows state_reason duplicate.
```

## 2026-12-23 22:25 PASS command: `python3 spike/spike.py claude`
Commit: 6e8cd81
Exit 0 in 1 s
```
model asked for: claude-sonnet-5-6, model that answered: claude-sonnet-5-6, time: 1.17s
tool call: ask_for_details {"missing": "steps to reproduce"}
input matches the strict schema: True
tokens in 660, out 57
PASS: one strict tool call came back and its input matches the schema.
```
