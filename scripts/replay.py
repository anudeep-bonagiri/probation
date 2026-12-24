#!/usr/bin/env python3
"""Pull closed issues from one public repo and store the human record for each.

  GITHUB_TOKEN=... python3 scripts/replay.py [how many issues, default 300]

Writes data/human_record.json. This is the maintainers' side only. The agent's side
(two Claude runs per issue) is added here once ANTHROPIC_API_KEY is set.
Run on the Mac, not on Vercel, so no run hits a function time limit.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from record import human_record, summarise  # noqa: E402

REPO = os.environ.get("PROBATION_REPO", "flutter/flutter")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "human_record.json")
API = "https://api.github.com"


def call(path, token, body=None, tries=4):
    headers = {"Accept": "application/vnd.github+json", "Authorization": "Bearer " + token, "User-Agent": "probation-replay"}
    data = json.dumps(body).encode() if body else None
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + path, data=data, headers=headers), timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                print("GitHub refused the token (401). GITHUB_TOKEN is wrong.")
                sys.exit(2)
            if e.code in (403, 429) and attempt < tries - 1:
                wait = int(e.headers.get("Retry-After") or 0) or 2 ** (attempt + 2)
                time.sleep(min(wait, 60))  # rate limited: back off and try again
                continue
            if e.code >= 500 and attempt < tries - 1:
                time.sleep(2 ** attempt)
                continue
            raise
        except urllib.error.URLError:
            if attempt == tries - 1:
                raise
            time.sleep(2 ** attempt)


def list_closed(token, want):
    owner, name = REPO.split("/")
    q = """query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){
      issues(states:CLOSED,first:100,after:$after,orderBy:{field:CREATED_AT,direction:DESC}){
        pageInfo{hasNextPage endCursor}
        nodes{number title createdAt closedAt stateReason author{login} duplicateOf{number}}}}}"""
    out, after = [], None
    while len(out) < want:
        d = call("/graphql", token, {"query": q, "variables": {"owner": owner, "name": name, "after": after}})
        if d.get("errors"):
            print("GitHub GraphQL error: " + d["errors"][0]["message"])
            sys.exit(1)
        page = d["data"]["repository"]["issues"]
        out += page["nodes"]
        if not page["pageInfo"]["hasNextPage"]:
            break
        after = page["pageInfo"]["endCursor"]
    return out[:want]


def timeline(number, token):
    events, page = [], 1
    while True:
        batch = call(f"/repos/{REPO}/issues/{number}/timeline?per_page=100&page={page}", token)
        events += batch
        if len(batch) < 100 or page >= 5:
            return events
        page += 1


def main():
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if not token:
        print("GITHUB_TOKEN is not set. Without it GitHub allows 60 requests an hour, too few for a replay. Set it in .env.local and run again.")
        return 2
    want = int(sys.argv[1]) if len(sys.argv) > 1 else 300
    t0 = time.time()
    nodes = list_closed(token, want)

    def one(node):
        rec = human_record(
            timeline(node["number"], token),
            REPO,
            author=(node.get("author") or {}).get("login"),
            graphql_duplicate_of=(node.get("duplicateOf") or {}).get("number"),
            number=node["number"],
        )
        return {"number": node["number"], "title": node["title"], "created_at": node["createdAt"], "closed_at": node["closedAt"], **rec}

    with ThreadPoolExecutor(max_workers=4) as pool:
        issues = list(pool.map(one, nodes))
    issues.sort(key=lambda i: i["number"])
    doc = {
        "repo": REPO,
        "pulled_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "source": "GitHub REST issue timelines plus the GraphQL duplicateOf field",
        "summary": summarise(issues),
        "issues": issues,
    }
    with open(OUT, "w") as f:
        json.dump(doc, f, indent=1)
        f.write("\n")
    print(f"{len(issues)} closed issues from {REPO} in {time.time() - t0:.0f}s, newest #{issues[-1]['number']}, oldest #{issues[0]['number']}")
    print(json.dumps(doc["summary"], indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
