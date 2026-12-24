import unittest

from record import human_record, issue_refs, summarise

REPO = "o/r"
PERSON = {"login": "maya", "type": "User"}
BOT = {"login": "triage[bot]", "type": "Bot"}
REPORTER = {"login": "sam", "type": "User"}


def labeled(actor, name):
    return {"event": "labeled", "actor": actor, "label": {"name": name}}


def unlabeled(actor, name):
    return {"event": "unlabeled", "actor": actor, "label": {"name": name}}


def comment(actor, body, assoc="MEMBER"):
    return {"event": "commented", "user": actor, "body": body, "author_association": assoc}


def closed(actor, reason=None):
    return {"event": "closed", "actor": actor, "state_reason": reason}


class HumanRecordTest(unittest.TestCase):
    def test_bot_labels_are_not_the_human_record(self):
        r = human_record([labeled(BOT, "needs-triage"), labeled(PERSON, "bug"), closed(PERSON)], REPO)
        self.assertEqual(r["labels"], ["bug"])
        self.assertEqual(r["bot_label_events"], 1)

    def test_a_label_taken_off_again_does_not_count(self):
        r = human_record([labeled(PERSON, "in triage"), labeled(PERSON, "bug"), unlabeled(PERSON, "in triage")], REPO)
        self.assertEqual(r["labels"], ["bug"])

    def test_duplicate_needs_a_person_and_the_duplicate_reason(self):
        events = [comment(PERSON, "Same as #12, closing."), closed(PERSON, "duplicate")]
        r = human_record(events, REPO, graphql_duplicate_of=12)
        self.assertTrue(r["closed_as_duplicate"])
        self.assertEqual(r["duplicate_of"], [12])
        by_bot = human_record([comment(PERSON, "Same as #12"), closed(BOT, "duplicate")], REPO)
        self.assertFalse(by_bot["closed_as_duplicate"])
        self.assertEqual(by_bot["duplicate_of"], [])
        not_dup = human_record([comment(PERSON, "Fixed by #12"), closed(PERSON, "completed")], REPO)
        self.assertFalse(not_dup["closed_as_duplicate"])

    def test_both_sources_are_kept_when_they_differ(self):
        events = [comment(PERSON, "See https://github.com/o/r/issues/40"), closed(PERSON, "duplicate")]
        r = human_record(events, REPO, graphql_duplicate_of=12)
        self.assertEqual(r["duplicate_of"], [12, 40])

    def test_target_comes_from_the_closer_not_another_commenter(self):
        events = [comment(REPORTER, "maybe #7?", "NONE"), comment({"login": "li", "type": "User"}, "or #8"), closed(PERSON, "duplicate")]
        r = human_record(events, REPO, author="sam")
        self.assertTrue(r["closed_as_duplicate"])
        self.assertEqual(r["duplicate_of"], [])

    def test_reopen_clears_the_close(self):
        events = [comment(PERSON, "dup of #12"), closed(PERSON, "duplicate"), {"event": "reopened", "actor": PERSON}]
        self.assertFalse(human_record(events, REPO)["closed_as_duplicate"])

    def test_asked_for_details_is_a_fixed_rule(self):
        self.assertTrue(human_record([comment(PERSON, "Could you please share the logs?")], REPO)["asked_for_details"])
        self.assertTrue(human_record([labeled(PERSON, "waiting for customer response")], REPO)["asked_for_details"])
        self.assertFalse(human_record([comment(PERSON, "Thanks, fixed in the next release.")], REPO)["asked_for_details"])
        self.assertFalse(human_record([comment(REPORTER, "Could you please share a fix?", "NONE")], REPO, author="sam")["asked_for_details"])

    def test_issue_refs(self):
        self.assertEqual(issue_refs("dup of #12 and https://github.com/o/r/issues/40, not other/x#9", REPO), [12, 40])

    def test_summary_counts(self):
        a = human_record([labeled(PERSON, "bug"), comment(PERSON, "#12"), closed(PERSON, "duplicate")], REPO, graphql_duplicate_of=12)
        b = human_record([labeled(PERSON, "bug"), labeled(PERSON, "docs"), closed(PERSON)], REPO)
        c = human_record([closed(BOT)], REPO)
        s = summarise([a, b, c])
        self.assertEqual(s["issues"], 3)
        self.assertEqual(s["most_common_label"], "bug")
        self.assertEqual(s["issues_with_most_common_label"], 2)
        self.assertEqual(s["closed_as_duplicate"], 1)
        self.assertEqual(s["duplicate_sources_agree"], 1)
        self.assertEqual(s["closed_by_a_person"], 2)


if __name__ == "__main__":
    unittest.main()
