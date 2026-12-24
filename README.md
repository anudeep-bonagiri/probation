# Probation

For open source maintainers: a triage agent that starts with no powers and earns each one by matching what you did.

This file describes only what runs today.

## What runs today

- `gate/gate.ts`: the permission check, in plain code. A Wilson lower bound per action type, a bar set by what a mistake costs, a forward test on later issues, a hash over model, prompt and tool schema, and per-call checks (no acting alone on security, data loss or crash issues; no duplicate close against a closed issue, a duplicate, or itself).
- `scripts/record.py`: reads one public issue timeline and writes down what a maintainer really did, by fixed rules. Bot actions are left out.
- `scripts/replay.py`: pulls closed issues from flutter/flutter and stores the human record in `data/human_record.json`.
- `app/page.tsx`: one page with the ladder, the bars, the fingerprint and the human record.
- `spike/spike.py`: the smallest live check of the GitHub timeline and of one strict Claude tool call.

## What does not run yet

The agent itself. No Claude key is set, so no issue has been run through the model and every rung is at watch only. The page says so. The two buttons on the page are off. There is no webhook, no database and no deployment yet.

## Run it

```
npm install
npm test                           # gate tests and human record tests
python3 spike/spike.py github      # live GitHub check, works without a token
python3 spike/spike.py claude      # needs ANTHROPIC_API_KEY
GITHUB_TOKEN=... python3 scripts/replay.py 300
npm run dev                        # the page, on http://localhost:3000
```

Recorded live runs are in `docs/PROOF.md`.
