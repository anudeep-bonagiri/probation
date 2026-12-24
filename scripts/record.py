"""Turn one public issue timeline into the human record: what a maintainer really did.

Fixed written rules, no model:
- A person is an account of type User whose login does not end in [bot].
- Labels: labels a person added that were still on the issue at the end of the timeline.
- Duplicate: the issue was closed by a person with state_reason duplicate. The target is
  GitHub's own duplicateOf field when it is given. The issue number in the closer's last
  comment before the close is read too, and kept as a second source.
- Asked for details: a maintainer (MEMBER, OWNER or COLLABORATOR, and not the reporter)
  added one of NEEDS_INFO_LABELS, or wrote a comment that matches ASK_PATTERN.
"""
import re

MAINTAINER = ("MEMBER", "OWNER", "COLLABORATOR")
NEEDS_INFO_LABELS = ("waiting for customer response",)
ASK_PATTERN = re.compile(
    r"(could|can|would) you (please )?(provide|share|post|attach|upload|add|confirm|try)"
    r"|please (provide|share|post|attach|upload)"
    r"|(minimal|complete)[^.\n]{0,40}(reproducible|repro|code sample)"
    r"|steps to reproduce"
    r"|output of `?flutter doctor",
    re.I,
)


def is_person(actor):
    return bool(actor) and actor.get("type") == "User" and not (actor.get("login") or "").endswith("[bot]")


def issue_refs(text, repo):
    pattern = r"(?:(?<![\w/])#|github\.com/%s/issues/)(\d+)" % re.escape(repo)
    return [int(n) for n in re.findall(pattern, text or "")]


def human_record(events, repo, author=None, graphql_duplicate_of=None, number=None):
    on_issue = {}  # label -> True when a person added it
    bot_label_events = 0
    asked_rule = None
    last_ref_by = {}  # login -> issue number from that maintainer's latest comment
    close = None
    comment_target = None

    for e in events:
        kind = e.get("event")
        actor = e.get("actor") or e.get("user") or {}
        login = actor.get("login")
        if kind == "labeled":
            name = (e.get("label") or {}).get("name")
            if not name:
                continue
            if is_person(actor):
                on_issue[name] = True
                if name in NEEDS_INFO_LABELS and login != author and asked_rule is None:
                    asked_rule = "label: " + name
            else:
                bot_label_events += 1
                on_issue[name] = False
        elif kind == "unlabeled":
            on_issue.pop((e.get("label") or {}).get("name"), None)
        elif kind == "commented":
            if not is_person(actor) or login == author or e.get("author_association") not in MAINTAINER:
                continue
            body = e.get("body") or ""
            m = ASK_PATTERN.search(body)
            if m and asked_rule is None:
                asked_rule = "comment: " + m.group(0).lower()
            refs = [r for r in issue_refs(body, repo) if r != number]
            if refs:
                last_ref_by[login] = refs[0]
        elif kind == "closed":
            close = {"by": login, "by_person": is_person(actor), "state_reason": e.get("state_reason")}
            comment_target = last_ref_by.get(login)
        elif kind == "reopened":
            close = None
            comment_target = None

    is_dup = bool(close and close["by_person"] and close["state_reason"] == "duplicate")
    targets = []
    if is_dup:
        for t in (graphql_duplicate_of, comment_target):
            if t and t not in targets:
                targets.append(t)
    return {
        "labels": sorted(name for name, by_person in on_issue.items() if by_person),
        "bot_label_events": bot_label_events,
        "closed_by": close and close["by"],
        "closed_by_person": bool(close and close["by_person"]),
        "state_reason": close and close["state_reason"],
        "closed_as_duplicate": is_dup,
        "duplicate_of": targets,
        "duplicate_from_github_field": graphql_duplicate_of if is_dup else None,
        "duplicate_from_comment": comment_target if is_dup else None,
        "asked_for_details": asked_rule is not None,
        "asked_rule": asked_rule,
    }


def summarise(issues):
    """Counts for the page. Every number here comes from the stored record."""
    n = len(issues)
    labelled = [i for i in issues if i["labels"]]
    counts = {}
    for i in issues:
        for name in i["labels"]:
            counts[name] = counts.get(name, 0) + 1
    top = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    dups = [i for i in issues if i["closed_as_duplicate"]]
    both = [i for i in dups if i["duplicate_from_github_field"] and i["duplicate_from_comment"]]
    return {
        "issues": n,
        "closed_by_a_person": sum(1 for i in issues if i["closed_by_person"]),
        "with_a_label_from_a_person": len(labelled),
        "label_events_by_bots": sum(i["bot_label_events"] for i in issues),
        "distinct_labels": len(counts),
        "top_labels": [{"label": k, "issues": v} for k, v in top[:8]],
        "most_common_label": top[0][0] if top else None,
        "issues_with_most_common_label": top[0][1] if top else 0,
        "closed_as_duplicate": len(dups),
        "duplicate_target_from_github_field": sum(1 for i in dups if i["duplicate_from_github_field"]),
        "duplicate_target_from_comment": sum(1 for i in dups if i["duplicate_from_comment"]),
        "duplicate_both_sources": len(both),
        "duplicate_sources_agree": sum(1 for i in both if i["duplicate_from_github_field"] == i["duplicate_from_comment"]),
        "asked_for_details": sum(1 for i in issues if i["asked_for_details"]),
    }
