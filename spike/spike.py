#!/usr/bin/env python3
"""Spike: prove the two things Probation rests on, live.

  python3 spike/spike.py github   real issue timelines from a public repo
  python3 spike/spike.py claude   one strict tool call to the pinned model
  python3 spike/spike.py          both

Standard library only. Keys come from the environment, never from this file.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

REPO = os.environ.get("PROBATION_REPO", "flutter/flutter")
MODEL = os.environ.get("PROBATION_MODEL", "claude-sonnet-5-6")
API = "https://api.github.com"


def gh(path, token):
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "probation-spike",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(API + path, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r), r.headers
    except urllib.error.HTTPError as e:
        if e.code in (401, 403, 429):
            left = e.headers.get("X-RateLimit-Remaining")
            why = "rate limit used up" if left == "0" else "token missing or wrong"
            print(f"GitHub said {e.code}: {why}. Set GITHUB_TOKEN in .env.local and run again.")
            sys.exit(2)
        raise


def graphql(query, token):
    req = urllib.request.Request(
        API + "/graphql",
        data=json.dumps({"query": query}).encode(),
        headers={"Authorization": "Bearer " + token, "User-Agent": "probation-spike"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def spike_github():
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    print(f"repo: {REPO}")
    print("token: " + ("set" if token else "NOT set, reading as an anonymous caller (60 requests an hour)"))
    start = time.time()

    def search(q, n):
        data, _ = gh(f"/search/issues?q=repo:{REPO}+is:issue+{q}&sort=created&order=desc&per_page={n}", token)
        return [i["number"] for i in data["items"]]

    dupes = search("reason:duplicate", 4)
    others = search("is:closed+-reason:duplicate", 6)
    numbers = dupes + others
    first_value_at = None
    labeled = labeled_ok = closes = closes_with_actor = 0
    dupes_with_reason = target_in_event = target_in_comment = 0
    human_labels = bot_labels = 0
    event_kinds = set()
    owner, name = REPO.split("/")

    for n in numbers:
        t0 = time.time()
        events, headers = gh(f"/repos/{REPO}/issues/{n}/timeline?per_page=100", token)
        if first_value_at is None:
            first_value_at = time.time() - start
        is_dupe = n in dupes
        close_reason = None
        event_target = None
        comment_target = None
        last_member_ref = None
        for e in events:
            kind = e.get("event")
            event_kinds.add(kind)
            actor = e.get("actor") or e.get("user") or {}
            if kind == "labeled":
                labeled += 1
                if (e.get("label") or {}).get("name") and actor.get("login"):
                    labeled_ok += 1
                if actor.get("type") == "Bot":
                    bot_labels += 1
                else:
                    human_labels += 1
            elif kind == "commented":
                if e.get("author_association") in ("MEMBER", "OWNER", "COLLABORATOR"):
                    m = re.search(r"(?:#|/%s/issues/)(\d+)" % re.escape(REPO), e.get("body") or "")
                    if m:
                        last_member_ref = int(m.group(1))
            elif kind == "marked_as_duplicate":
                event_target = "marked_as_duplicate event present"
            elif kind == "closed":
                closes += 1
                if actor.get("login"):
                    closes_with_actor += 1
                close_reason = e.get("state_reason")
                comment_target = last_member_ref
                for key in ("duplicate_of", "duplicate", "canonical", "source"):
                    if e.get(key):
                        event_target = f"closed event field {key}"
        if is_dupe:
            if close_reason == "duplicate":
                dupes_with_reason += 1
            if event_target:
                target_in_event += 1
            if comment_target:
                target_in_comment += 1
        print(
            f"  #{n}: {len(events)} events in {time.time() - t0:.2f}s, close reason {close_reason}"
            + (f", duplicate target from event: {event_target}, from maintainer comment: #{comment_target}" if is_dupe else "")
        )

    print(f"first real value after {first_value_at:.2f}s, all {len(numbers)} timelines in {time.time() - start:.2f}s")
    print(f"labeled events: {labeled}, with label name and actor: {labeled_ok} (by people: {human_labels}, by bots: {bot_labels})")
    print(f"closed events: {closes}, with actor: {closes_with_actor}")
    print(f"duplicate issues: {len(dupes)}, close shows state_reason duplicate: {dupes_with_reason}")
    print(f"duplicate target carried by a timeline event: {target_in_event} of {len(dupes)}")
    print(f"duplicate target readable from the maintainer's comment before the close: {target_in_comment} of {len(dupes)}")
    print(f"event kinds seen: {', '.join(sorted(k for k in event_kinds if k))}")
    print(f"rate limit left: {headers.get('X-RateLimit-Remaining')} of {headers.get('X-RateLimit-Limit')}")

    if token:
        found = 0
        for n in dupes:
            q = '{repository(owner:"%s",name:"%s"){issue(number:%d){stateReason duplicateOf{number}}}}' % (owner, name, n)
            issue = graphql(q, token)["data"]["repository"]["issue"]
            target = (issue.get("duplicateOf") or {}).get("number")
            found += 1 if target else 0
            print(f"  GraphQL #{n}: stateReason {issue['stateReason']}, duplicateOf #{target}")
        print(f"duplicate target from GraphQL duplicateOf: {found} of {len(dupes)}")
    else:
        print("GraphQL duplicateOf check skipped: GraphQL needs a token.")

    if labeled == 0 or labeled_ok < labeled or closes_with_actor < closes:
        print("FAIL: label or close events came back without an actor or a label name. This kills the idea.")
        return 1
    if dupes_with_reason < len(dupes):
        print("FAIL: a duplicate close did not show state_reason duplicate.")
        return 1
    print("PASS: every label event names the label and the actor, and every duplicate close shows state_reason duplicate.")
    return 0


TOOLS = [
    {
        "name": "add_label",
        "description": "Add one label from the repo's label list to the issue.",
        "strict": True,
        "input_schema": {
            "type": "object",
            "properties": {"label": {"type": "string", "enum": ["bug", "feature request", "documentation"]}},
            "required": ["label"],
            "additionalProperties": False,
        },
    },
    {
        "name": "ask_for_details",
        "description": "Ask the reporter for the details that are missing.",
        "strict": True,
        "input_schema": {
            "type": "object",
            "properties": {"missing": {"type": "string", "enum": ["steps to reproduce", "version", "logs"]}},
            "required": ["missing"],
            "additionalProperties": False,
        },
    },
    {
        "name": "close_as_duplicate",
        "description": "Close the issue as a duplicate of one named open issue.",
        "strict": True,
        "input_schema": {
            "type": "object",
            "properties": {"duplicate_of": {"type": "integer"}},
            "required": ["duplicate_of"],
            "additionalProperties": False,
        },
    },
]


def matches_schema(value, schema):
    if schema["type"] != "object" or not isinstance(value, dict):
        return False
    props = schema["properties"]
    if set(value) != set(schema["required"]) or not set(value) <= set(props):
        return False
    for key, rule in props.items():
        v = value[key]
        if rule["type"] == "string" and not isinstance(v, str):
            return False
        if rule["type"] == "integer" and (not isinstance(v, int) or isinstance(v, bool)):
            return False
        if "enum" in rule and v not in rule["enum"]:
            return False
    return True


def spike_claude():
    key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    if not key:
        print("ANTHROPIC_API_KEY is not set. Run `hack secret set ANTHROPIC_API_KEY`, then `hack secret env`, then this again.")
        return 2
    body = {
        "model": MODEL,
        "max_tokens": 2000,
        "tools": TOOLS,  # this model refuses a forced tool call, so the message asks for one
        "messages": [
            {
                "role": "user",
                "content": "Triage this issue with one tool call.\nTitle: App crashes when I open the settings page\nBody: It just crashes. Please fix.",
            }
        ],
    }
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=json.dumps(body).encode(),
        headers={"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
    )
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            reply = json.load(r)
    except urllib.error.HTTPError as e:
        detail = e.read().decode()[:300]
        if e.code == 401:
            print("The Claude API refused the key (401). ANTHROPIC_API_KEY is wrong.")
        else:
            print(f"The Claude API said {e.code}: {detail}")
        return 2
    took = time.time() - t0
    calls = [b for b in reply["content"] if b["type"] == "tool_use"]
    if not calls:
        print(f"FAIL: no tool call came back. stop_reason {reply.get('stop_reason')}")
        return 1
    call = calls[0]
    schema = next(t["input_schema"] for t in TOOLS if t["name"] == call["name"])
    ok = matches_schema(call["input"], schema)
    print(f"model asked for: {MODEL}, model that answered: {reply['model']}, time: {took:.2f}s")
    print(f"tool call: {call['name']} {json.dumps(call['input'])}")
    print(f"input matches the strict schema: {ok}")
    print(f"tokens in {reply['usage']['input_tokens']}, out {reply['usage']['output_tokens']}")
    if not ok:
        print("FAIL: the tool input does not match the schema.")
        return 1
    print("PASS: one strict tool call came back and its input matches the schema.")
    return 0


if __name__ == "__main__":
    part = sys.argv[1] if len(sys.argv) > 1 else "all"
    if part not in ("github", "claude", "all"):
        print("usage: spike.py [github|claude]")
        sys.exit(64)
    code = 0
    if part in ("github", "all"):
        code = spike_github() or code
    if part in ("claude", "all"):
        code = spike_claude() or code
    sys.exit(code)
