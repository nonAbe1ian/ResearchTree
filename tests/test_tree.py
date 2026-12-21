"""Run with python3 -B -m unittest discover -s tests -v. All writes stay in private temp projects."""
import json
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / "research-tree/scripts"))
import store
import tree
from model import impact
from store import (
    Conflict,
    dump,
    examples_list,
    for_html,
    index_text,
    initial_events,
    parse,
    publish,
    read,
    read_ledger,
    transact,
)


def fork(key="D1", parent="M1", **extra):
    return dict(
        op="node",
        id=key,
        title="Control variables",
        question="Can we reproduce it?",
        parents=[parent],
        branch=True,
        **extra,
    )


def review(key="R2", focus="M1", **extra):
    return dict(
        op="review",
        id=key,
        goal="G1",
        title="Recheck",
        focus=focus,
        reason="Existing material",
        test="Try a different input",
        trigger="Counterexamples",
        **extra,
    )


def evidence(key="E1", node="M1", path="a.txt", **extra):
    return dict(
        op="evidence",
        id=key,
        title="Reproducible sample",
        node=node,
        scope="This run only",
        path=path,
        result="Test result",
        **extra,
    )


def decision(state="done", **extra):
    return dict(
        op="decide",
        node="D1",
        state=state,
        reason="Decide based on the sample",
        sources=["E1"],
        **extra,
    )


def metric(key="K1", ev="E1", **extra):
    return dict(
        op="metric",
        id=key,
        evidence=ev,
        label="Method",
        name="Latency",
        direction="lower",
        context="Test conditions",
        value=3,
        unit="ms",
        **extra,
    )


def bud(key="B1", text="One sentence is enough"):
    return dict(op="bud", id=key, node="M1", text=text)


PLAN = dict(
    op="plan",
    id="P1",
    node="M1",
    hypothesis="There is a difference",
    test="Count lines",
    expect="Increase",
    accept="Expand the sample",
    reject="Check the measurement",
)
FRUIT = dict(
    op="fruit", id="F1", node="D1", title="Small tool", value="Reuse", review="R2", sources=["E3"]
)
SEED = dict(
    op="seed", id="S1", fruit="F1", question="Does it generalize?", test="Test on different data"
)


class Project(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name).resolve()
        self.root = self.path / "project"
        self.root.mkdir()
        self.folder = self.root / "roadmap"
        self.ledger = self.folder / "tree.md"
        self.page = self.folder / "index.html"
        for n in ("a", "b", "c"):
            (self.root / f"{n}.txt").write_text(n * 4, encoding="utf-8")
        self.events = initial_events(
            "Experiment",
            "Long-term direction",
            "Sample only",
            "Test requirements",
            "First question",
            "First step",
            project="P123",
        )
        self.initial = transact(
            self.root, self.events, create=True, confirm="G1", when="2020-01-01T16:01:00+00:00"
        )

    def apply(self, *events, **kwargs):
        return transact(self.root, list(events), **kwargs)

    def reject(self, *events, **kwargs):
        before = self.ledger.read_bytes()
        with self.assertRaises(ValueError):
            self.apply(*events, **kwargs)
        self.assertEqual(before, self.ledger.read_bytes())

    def packet(self, *events):
        return dict(
            format="research-tree/2", project="P123", base=self.initial["head"], events=list(events)
        )

    def chain(self):
        return self.apply(
            fork(),
            fork("D2"),
            evidence(),
            evidence("E2", "D1", "b.txt", depends=["E1"]),
            evidence("E3", "D1", "c.txt", depends=["E2"]),
            evidence("E4", "D2", "b.txt"),
            dict(decision(), sources=["E3"]),
            dict(decision(), node="D2", sources=["E4"]),
            review(sources=["E3"]),
            FRUIT,
            SEED,
            metric(),
            metric("K2", "E4", baseline="K1"),
            dict(op="cost", id="C1", evidence="E3", name="Total", unit="s", value=1.25),
            bud(),
            dict(op="tend", bud="B1", action="answered", sources=["E3"], reason="Tested"),
        )

    def test_01_initial_scope_and_local_time(self):
        s = read(self.root)
        self.assertEqual(s["reviews"]["R1"]["due"], "2020-01-09")
        self.assertEqual(s["nodes"]["M1"]["state"], "current")
        self.assertIn("Review due", tree.inbox(s))
        self.reject(*self.events, create=True, confirm="G1")
        self.reject(*self.events)
        self.reject(dict(review(), due="2019-01-01"))
        self.reject(dict(review(), due="2026-02-31"))

    def test_02_distinct_goal_versions(self):
        goal = dict(self.events[1], id="G2", title="Second direction")
        note = dict(review(), goal="G2")
        self.reject(goal, note)
        self.reject(goal, note, confirm="G1")
        self.reject(goal, confirm="G2")
        self.reject(goal, review(), confirm="G2")
        before = self.ledger.read_bytes()
        s = self.apply(goal, note, confirm="G2")
        self.assertEqual(list(s["goals"]), ["G1", "G2"])
        self.assertTrue(self.ledger.read_bytes().startswith(before))
        self.assertEqual(read(self.root), s)

    def test_03_one_trunk_and_acyclic_parents(self):
        self.reject(dict(fork(), parents=[]))
        self.reject(fork(parent="D1"))
        self.reject(fork(), dict(fork("D2"), parents=["D1", "D1"]))
        self.reject(fork(), dict(fork("M2", "D1"), branch=False))
        self.reject(dict(fork("M2"), branch=False), dict(fork("M3"), branch=False))
        self.reject(fork(), dict(fork("M1"), branch=False))
        self.reject(fork(), evidence(), decision("merged", into="M1"))
        self.reject(fork(), evidence(), decision("stopped"))
        self.reject(fork(), dict(decision(), sources=[]))
        self.reject(dict(decision(), node="M1"), evidence())
        self.reject(evidence(), dict(decision(), node="M1"))

    def test_04_stopped_and_reopen_are_separate(self):
        self.apply(fork(), evidence(), decision("stopped", reopen="When new data arrives"))
        self.reject(decision("open"))
        self.reject(fork("D2", "D1"))
        s = self.apply(fork("D2", reopens="D1"), review(focus="D2"))
        self.assertEqual(s["nodes"]["D1"]["decision"]["reopen"], "When new data arrives")
        self.assertEqual(s["focus"], "D2")
        self.reject(dict(decision("hold"), node="D2"))
        self.apply(dict(decision("hold"), node="D2"), review("R3", "Paused"))
        self.assertEqual(read(self.root)["focus"], "Paused")

    def test_05_merge_and_focus_commit_together(self):
        s = self.apply(
            fork(),
            evidence(),
            dict(fork("M2"), branch=False, parents=["M1", "D1"]),
            decision("merged", into="M2"),
            dict(decision(), node="M1"),
            review(focus="M2"),
        )
        self.assertEqual(s["nodes"]["D1"]["decision"]["into"], "M2")
        self.assertEqual([n["id"] for n in s["nodes"].values() if n["state"] == "current"], ["M2"])
        self.reject(decision("open"))
        self.apply(dict(decision(), node="M2"), review("R3", "Finished"))
        self.assertFalse(any(n["state"] == "current" for n in read(self.root)["nodes"].values()))

    def test_06_plan_precedes_measurement(self):
        self.reject(PLAN, evidence(plan="P1"))
        self.apply(PLAN)
        self.assertIn("Unverified P1", tree.inbox(read(self.root)))
        self.reject(fork(), evidence(node="D1", plan="P1"))
        s = self.apply(evidence(plan="P1"))
        self.assertLess(s["plans"]["P1"]["rev"], s["evidence"]["E1"]["rev"])
        self.assertNotIn("Unverified P1", tree.inbox(s))

    def test_07_dependency_faults_match_impact_not_route(self):
        s = self.chain()
        before = self.ledger.read_bytes()
        report = impact(s, "E1")
        self.assertEqual(report["downstream"], ["E2", "E3"])
        self.assertEqual(report["decisions"], [dict(node="D1", rev=2)])
        for g, ids in dict(
            metrics=["K1", "K2"],
            costs=["C1"],
            buds=["B1"],
            reviews=["R2"],
            fruits=["F1"],
            seeds=["S1"],
        ).items():
            self.assertEqual(report[g], ids)
        self.assertEqual(self.ledger.read_bytes(), before)
        (self.root / "a.txt").write_text("changed")
        s = read(self.root)
        self.assertEqual(list(s["risks"]), ["E1", "E2", "E3"])
        self.assertEqual(s["nodes"]["D2"]["risks"], [])
        self.assertEqual(s["nodes"]["D1"]["risks"], ["E3"])
        for g in ("reviews", "metrics", "costs", "buds", "fruits", "seeds"):
            self.assertEqual([k for k, r in s[g].items() if r["risks"]], report[g])
        with self.assertRaisesRegex(ValueError, "out of date"):
            publish(self.root, True)
        publish(self.root)
        index = (self.folder / "README.md").read_text()
        self.assertIn("### **Needs review** R2", index)
        self.assertIn("**Needs review** **Next M1", index)
        self.assertIn("B1 · **Needs review**", index)
        self.assertIn("Affected buds", tree.inbox(s))
        self.assertEqual(self.ledger.read_bytes(), before)
        (self.root / "a.txt").unlink()
        self.assertIn("Source file missing or unreadable", read(self.root)["risks"]["E1"])
        (self.root / "a.txt").write_text("aaaa")
        self.assertFalse(publish(self.root)["risks"])

    def test_08_flag_requires_resolution_and_blocks_new_claims(self):
        self.chain()
        flag = dict(op="flag", evidence="E1", reason="Check inputs")
        self.apply(flag)
        self.reject(flag)
        self.reject(dict(FRUIT, id="F2"))
        self.reject(dict(SEED, id="S2"))
        self.reject(fork("D3", seed="S1"))
        self.reject(evidence("E5", depends=["E2"]))
        self.reject(dict(decision(), sources=["E3"]))
        self.reject(metric("K3", "E3"))
        self.reject(
            bud("B2"), dict(op="tend", bud="B2", action="answered", sources=["E3"], reason="None")
        )
        self.apply(review("R3", sources=["E2"]))
        clear = dict(op="clear", evidence="E1", reason="Checked")
        (self.root / "a.txt").write_text("changed")
        self.reject(clear)
        (self.root / "a.txt").write_text("aaaa")
        s = self.apply(clear)
        self.assertFalse(s["risks"])
        self.assertEqual([r["op"] for r in s["changes"]], ["flag", "clear"])

    def test_09_bud_lifecycle_and_local_seed(self):
        self.apply(bud(text="Verbatim  keep spacing"))
        self.reject(dict(op="tend", bud="B1", action="answered", reason="No evidence"))
        self.apply(dict(op="tend", bud="B1", action="sleep", reason="Wait for a new sample"))
        s = self.apply(
            fork(),
            dict(op="tend", bud="B1", action="grown", target="D1", reason="Verify independently"),
        )
        self.assertEqual(s["buds"]["B1"]["text"], "Verbatim  keep spacing")
        self.assertEqual(len(s["buds"]["B1"]["history"]), 2)
        self.reject(dict(op="tend", bud="B1", action="withdrawn", reason="Too late"))
        self.reject(SEED)
        self.reject(dict(FRUIT, sources=[]))
        self.reject(evidence("E3"), FRUIT)
        s = self.apply(evidence("E3", "D1"), review(), FRUIT, SEED)
        self.assertEqual(s["focus"], "M1")
        self.assertNotIn("sprout", s["seeds"]["S1"])
        s = self.apply(fork("D2", seed="S1"))
        self.assertEqual(s["seeds"]["S1"]["sprout"], "D2")
        self.reject(fork("D3", seed="S1"))

    def test_10_units_comparison_and_costs(self):
        self.apply(evidence(), metric())
        for key, bad in dict(
            name="Throughput", unit="s", context="Different", direction="higher"
        ).items():
            self.reject(dict(metric("K2", baseline="K1"), **{key: bad}))
        for x in (False, -1, 10**102, float("inf"), float("nan")):
            self.reject(
                dict(op="cost", id="C1", evidence="E1", name="Time", unit="seconds", value=x)
            )
        s = self.apply(dict(metric("K2", baseline="K1"), value=2.25))
        self.assertEqual(s["metrics"]["K2"]["delta"], -0.75)

    def test_11_preview_scope_and_symlinks(self):
        (self.path / "outside.txt").write_text("secret")
        (self.root / "bad.txt").symlink_to(self.path / "outside.txt")
        (self.root / ".private").write_text("secret")
        (self.root / "measure.py").write_text("print(42)")
        for path in [
            "../outside.txt",
            "/tmp/out.txt",
            "bad.txt",
            ".private",
            "roadmap/tree.md",
            "roadmap/index.html",
            "roadmap/README.md",
            "a\\b",
            "does-not-exist",
        ]:
            self.reject(evidence(path=path))
        with self.assertRaisesRegex(ValueError, r"measure\.py .*\.txt"):
            self.apply(evidence(path="measure.py", preview=True))
        (self.root / "a.txt").write_text("€" * 6000, encoding="utf-8")
        s = self.apply(evidence(path="measure.py"), evidence("E2", preview=True))
        self.assertNotIn("excerpt", s["evidence"]["E1"])
        self.assertEqual(len(s["evidence"]["E2"]["excerpt"]), 5000)
        self.assertTrue(s["evidence"]["E2"]["truncated"])

    def test_12_input_is_data(self):
        raw = "</script><script>window.bad=1</script>\n![leak](https://example.invalid/)"
        s = self.apply(bud(text=raw))
        self.assertNotIn(raw, self.page.read_text())
        self.assertNotIn("![leak]", index_text(s))
        self.assertNotIn("<script>", index_text(s))
        self.assertEqual(json.loads(for_html(s))["buds"]["B1"]["text"], raw)
        for event in [
            bud(""),
            bud("NonASCIIé"),
            bud("constructor"),
            bud(text="   "),
            bud(text="n" * 501),
            dict(bud(), typo=True),
            dict(bud(), text=7),
            dict(bud(), id=["B1"]),
            dict(bud(), node="unknown"),
            dict(evidence(), depends=["E1"]),
            dict(evidence(), sha256="a"),
        ]:
            self.reject(event)
        with self.assertRaisesRegex(ValueError, "Duplicate JSON key"):
            parse('{"id":1,"id":2}')

    def test_13_project_packet_import_and_retries(self):
        pkt = self.packet(bud())
        preview = transact(self.root, packet=pkt, dry_run=True)
        self.assertEqual(preview["revision"], 2)
        self.assertEqual(read(self.root)["revision"], 1)
        s = transact(self.root, packet=pkt)
        self.assertEqual(transact(self.root, packet=pkt, base=pkt["base"])["head"], s["head"])
        for invalid in [
            dict(pkt, project="other"),
            dict(pkt, format="unknown"),
            self.packet(bud(text="Conflicting ID")),
            self.packet(fork()),
            self.packet(*[bud()] * 101),
        ]:
            with self.assertRaises(ValueError):
                transact(self.root, packet=invalid)
        self.assertEqual(read(self.root)["revision"], 2)

    def test_14_history_corruption_and_stale_page(self):
        self.apply(bud())
        data = self.ledger.read_text()
        for text in (data.replace("One sentence", "Two sentences"), data[:-1], data + "?"):
            with self.assertRaises(ValueError):
                read_ledger(text)
        self.page.unlink()
        with self.assertRaisesRegex(ValueError, "index.html"):
            publish(self.root, True)
        err = StringIO()
        with redirect_stdout(StringIO()), redirect_stderr(err):
            tree.main(["--project", str(self.root), "status", "--node", "M1"])
        self.assertIn("Missing view", err.getvalue())
        self.assertFalse(self.page.exists())
        publish(self.root)
        publish(self.root, True)

    def test_15_concurrent_updates_and_preconditions(self):
        base = self.initial["head"]

        def post(i):
            try:
                return self.apply(bud("B" + str(i)), base=base)["revision"]
            except Conflict:
                return -1

        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(sorted(pool.map(post, range(4))), [-1, -1, -1, 2])
        self.assertEqual(len(read(self.root)["buds"]), 1)
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda i: self.apply(bud("B" + str(i))), range(4, 9)))
        self.assertEqual(len(publish(self.root, True)["buds"]), 6)

    def test_16_failed_render_does_not_duplicate_ledger(self):
        actual = store.atomic

        def fail(path, data):
            if path == self.page:
                raise OSError("full")
            return actual(path, data)

        with patch.object(store, "atomic", side_effect=fail), self.assertRaisesRegex(
            ValueError, "History saved"
        ):
            self.apply(bud())
        self.assertIn("B1", read(self.root)["buds"])
        self.assertEqual(publish(self.root)["revision"], 2)
        self.assertEqual(publish(self.root, True)["revision"], 2)

    def test_17_gallery_is_explicit_and_local(self):
        self.assertEqual(examples_list(self.root), [])
        p = self.folder / "examples.json"
        for url in (
            "https://example.invalid/",
            "javascript:alert(1)",
            "../private",
            "//example.invalid",
        ):
            p.write_text(dump([dict(name="External", url=url)]))
            self.reject(bud())
        p.write_text(dump([dict(name="Project", url="../roadmap/index.html")]))
        self.assertEqual(len(examples_list(self.root)), 1)

    def test_18_refuse_existing_files_and_external_outputs(self):
        another = self.path / "another"
        (another / "roadmap").mkdir(parents=True)
        p = another / "roadmap" / "README.md"
        p.write_text("keep")
        with self.assertRaises(ValueError):
            transact(another, self.events, create=True, confirm="G1")
        self.assertEqual(p.read_text(), "keep")
        p.unlink()
        p.symlink_to(self.ledger)
        with self.assertRaises(ValueError):
            transact(another, self.events, create=True, confirm="G1")
        self.assertEqual(read(self.root)["head"], self.initial["head"])

    def test_19_move_only_the_original_bytes(self):
        self.apply(evidence(preview=True), metric())
        move = dict(op="relocate", evidence="E1", path="b.txt", reason="Archive test sample")
        self.reject(move)
        self.reject(dict(move, path="a.txt"))
        self.reject(dict(move, path="../outside.txt"))
        (self.root / "original.dat").write_bytes(b"aaaa")
        self.reject(dict(move, path="original.dat"))
        (self.root / "b.txt").write_bytes(b"aaaa")
        (self.root / "a.txt").write_bytes(b"newer")
        self.assertTrue(read(self.root)["metrics"]["K1"]["risks"])
        s = self.apply(move)
        self.assertEqual(s["evidence"]["E1"]["locations"][0]["previous"], "a.txt")
        self.assertEqual(s["evidence"]["E1"]["path"], "b.txt")
        self.assertFalse(s["risks"])
        self.apply(dict(op="flag", evidence="E1", reason="Review the measurement"))
        (self.root / "c.txt").write_bytes(b"aaaa")
        s = self.apply(dict(move, path="c.txt"))
        self.assertEqual(s["risks"], {"E1": ["Review the measurement"]})
        self.assertEqual(s["evidence"]["E1"]["excerpt"], "aaaa")

    def test_20_nested_roadmap_keeps_project_evidence(self):
        repo = self.path / "nested"
        logs = repo / "project logs"
        logs.mkdir(parents=True)
        folder = logs / "roadmap"
        (repo / ".research-tree.json").write_text(dump({"roadmap": "project logs/roadmap"}))
        (repo / "result.txt").write_text("original")
        transact(repo, self.events, create=True, confirm="G1")
        transact(repo, [evidence(path="result.txt"), bud()])
        self.assertFalse((repo / "roadmap").exists())
        self.assertTrue((folder / "tree.md").is_file())
        self.assertTrue((folder / ".tree.lock").is_file())
        self.assertIn("One sentence is enough", (folder / "index.html").read_text())
        for name in ["tree.md", "README.md", "index.html"]:
            with self.assertRaises(ValueError):
                transact(repo, [evidence("E2", path="project logs/roadmap/" + name)])
        (folder / "index.html").unlink()
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()) as err:
            self.assertEqual(tree.main(["--project", str(repo), "status"]), 0)
            self.assertIn("index.html", err.getvalue())
        publish(repo)
        self.assertFalse(publish(repo, check=True)["risks"])
        (repo / "result.txt").write_text("changed")
        self.assertIn("E1", read(repo)["risks"])

    def test_21_roadmap_cannot_escape_or_shadow_existing_tree(self):
        config = self.root / ".research-tree.json"
        logs = self.root / "logs"
        logs.mkdir()
        config.write_text(dump({"roadmap": "logs/roadmap"}))
        with self.assertRaises(ValueError):
            transact(self.root, self.events, create=True, confirm="G1")
        self.assertFalse((logs / "roadmap").exists())
        (logs / "link").symlink_to(self.path, target_is_directory=True)
        cfg = logs / ".research-tree.json"
        for path in (
            "link/roadmap",
            "../roadmap",
            "/roadmap",
            "absent/roadmap",
            "other",
            ".git/roadmap",
        ):
            cfg.write_text(dump({"roadmap": path}))
            with self.assertRaises(ValueError, msg=path):
                transact(logs, self.events, create=True, confirm="G1")
        self.assertFalse((self.path / "roadmap").exists())
        cfg.write_text('{"roadmap": "roadmap", "roadmap": "roadmap"}')
        with self.assertRaises(ValueError):
            transact(logs, self.events, create=True, confirm="G1")
        cfg.unlink()
        cfg.symlink_to(config)
        with self.assertRaises(ValueError):
            transact(logs, self.events, create=True, confirm="G1")

    def test_22_describe_preserves_research_and_prior_revisions(self):
        before = self.chain()
        original = self.ledger.read_bytes()
        old_node = before["nodes"]["D1"]
        labels = dict(
            title="Check the sample",
            caption="Check input",
            summary="Compare results on a fixed sample",
        )
        edit = dict(op="describe", node="D1", **labels)
        for k, v in [
            ("question", "Different study"),
            ("parents", []),
            ("branch", False),
            ("state", "open"),
            ("sources", ["E1"]),
            ("title", " "),
            ("summary", ""),
        ]:
            self.reject(dict(edit, **{k: v}))
        self.reject(dict(edit, node="missing"))
        self.apply(edit, base=before["head"], dry_run=True)
        self.assertEqual(self.ledger.read_bytes(), original)
        self.apply(edit, base=before["head"])
        self.assertTrue(self.ledger.read_bytes().startswith(original))
        after = publish(self.root, check=True)
        self.assertEqual(after["nodes"]["D1"], {**old_node, **labels})
        for field in ("evidence", "reviews", "decisions", "fruits", "metrics", "focus", "risks"):
            self.assertEqual(after[field], before[field])
        self.assertIn(labels["summary"], self.page.read_text())
        self.reject(edit)

    def test_23_original_v2_history_stays_append_only(self):
        original = self.ledger.read_text(encoding="utf-8")
        self.assertTrue(original.startswith(store.HEADER))
        legacy = store.LEGACY_HEADER + original[len(store.HEADER) :]
        self.ledger.write_text(legacy, encoding="utf-8")
        self.assertEqual(read(self.root)["head"], self.initial["head"])
        with self.assertRaisesRegex(ValueError, "Invalid ledger"):
            read_ledger(legacy.replace("Research Tree", "A different format", 1))
        for i, (token, label) in enumerate(
            [(r"\u6682\u505c", "Paused"), (r"\u7ed3\u675f", "Finished")]
        ):
            previous = self.ledger.read_bytes()
            data = self.apply(
                review("R" + str(i + 2), focus=token.encode().decode("unicode_escape"))
            )
            self.assertTrue(self.ledger.read_bytes().startswith(previous))
            self.assertEqual(data["focus"], label)
            self.assertEqual(read(self.root)["reviews"]["R" + str(i + 2)]["focus"], label)
        before = self.ledger.read_bytes()
        self.apply(bud(text="A new note on a legacy tree"))
        self.assertTrue(self.ledger.read_bytes().startswith(before))
        self.assertEqual(publish(self.root, check=True)["focus"], "Finished")


if __name__ == "__main__":
    unittest.main()
