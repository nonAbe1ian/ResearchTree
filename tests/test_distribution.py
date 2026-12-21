"""Reproduce the public demo and check the offline distribution in isolation."""
import csv
import json
import re
import shutil
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path
from statistics import mean
from tempfile import TemporaryDirectory

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / "research-tree/scripts"))
from model import impact
from store import publish, transact


class Distribution(unittest.TestCase):
    @unittest.skipUnless((BASE / ".git").exists() and shutil.which("git"), "Requires a checkout")
    def test_tracked_project_and_release_files(self):
        # Check the index too. Ignore rules cannot protect an already tracked file.
        files = subprocess.check_output(["git", "ls-files", "-z"], cwd=BASE).decode().split("\0")
        allowed = {
            "examples/paper-flight/flights.csv",
            "examples/paper-flight/roadmap/tree.md",
            "examples/paper-flight/roadmap/README.md",
            "examples/paper-flight/roadmap/index.html",
            "dist/research-tree-demo.html",
            "dist/research-tree-v2.zip",
            "docs/paper-flight-growth.gif",
            "docs/paper-flight-tree.png",
            "docs/paper-flight-tree-phone.png",
            "docs/paper-flight-roadmap.png",
            "docs/paper-flight-roadmap-phone.png",
        }
        for name in files:
            if (
                name.startswith(("examples/", "dist/", "checks/", ".build/"))
                or "roadmap" in Path(name).parts
                or name.startswith("docs/") and not name.endswith(".md")
                or name.startswith("records") and name.endswith(".json")
                or name == ".research-tree.json"
            ):
                self.assertTrue(name in allowed, "Review unexpected tracked project or release files")

    def test_standalone_demo(self):
        with TemporaryDirectory() as tmp:
            dst = Path(tmp).resolve() / "paper flight"
            subprocess.run(
                [sys.executable, "-B", str(BASE / "tools/demo.py"), "--out", str(dst)],
                check=True,
                cwd=tmp,
                capture_output=True,
            )
            example = BASE / "examples/paper-flight"
            for name in ("flights.csv", "roadmap/tree.md", "roadmap/README.md", "roadmap/index.html"):
                self.assertEqual((example / name).read_bytes(), (dst / name).read_bytes(), name)
            page = (BASE / "dist/research-tree-demo.html").read_text(encoding="utf-8")
            self.assertEqual((dst / "roadmap/index.html").read_text(encoding="utf-8"), page)
            packet = json.loads(page.split('id="payload">', 1)[1].split("</script>", 1)[0])
            self.assertIsNone(packet["web"])
            self.assertFalse(packet["examples"])
            state = publish(dst, check=True)
            self.assertEqual(packet["tree"], state)
            self.assertFalse(state["risks"])
            self.assertTrue(state["config"]["example"])
            self.assertIn("synthetic", state["goals"]["G1"]["limits"])
            self.assertEqual(state["buds"]["B1"]["action"], "grown")
            self.assertEqual(state["seeds"]["S1"]["fruit"], "F1")
            with (dst / "flights.csv").open(encoding="utf-8") as file:
                rows = list(csv.DictReader(file))
            for endpoint, expected in (("touch", 50), ("stop", -30)):
                delta = mean(
                    int(row["glider_" + endpoint + "_cm"]) - int(row["dart_" + endpoint + "_cm"])
                    for row in rows
                )
                self.assertEqual(delta, expected)
                if endpoint == "touch":
                    self.assertEqual(delta, state["metrics"]["K2"]["delta"])
            self.assertNotRegex(page, r"<(?:script|img)\b[^>]*\bsrc\s*=")
            self.assertNotRegex(page, r"/(?:Users|home)/|file://")
            self.assertNotRegex(page, r"[\u3400-\u9fff]")
            # A draft from the portable file can be imported into the matching fresh project.
            data = dict(
                format="research-tree/2",
                project=state["config"]["project"],
                base=state["head"],
                events=[dict(op="bud", id="B3", node="M4", text="Try a new paper weight")],
            )
            self.assertEqual(transact(dst, packet=data)["revision"], state["revision"] + 1)
            self.assertEqual(transact(dst, packet=data)["revision"], state["revision"] + 1)

    def test_flight_history_and_evidence(self):
        s = publish(BASE / "examples/paper-flight", check=True)
        self.assertEqual(s["config"]["project"], "PaperFlightDemoV2")
        self.assertEqual(s["focus"], "M4")
        self.assertEqual(s["nodes"]["M3"]["parents"], ["M2", "D2"])
        self.assertEqual(s["nodes"]["D2"]["decision"]["into"], "M3")
        self.assertEqual(s["nodes"]["D1"]["state"], "stopped")
        self.assertTrue(s["nodes"]["D1"]["decision"]["reopen"])
        self.assertLess(s["plans"]["P1"]["rev"], s["evidence"]["E2"]["rev"])
        self.assertEqual({e["path"] for e in s["evidence"].values()}, {"flights.csv"})
        risks = impact(s, "E2")
        self.assertEqual(risks["metrics"], ["K1", "K2"])
        self.assertEqual(risks["reviews"], ["R2"])
        self.assertEqual(risks["fruits"], ["F1"])
        self.assertEqual(risks["seeds"], ["S1"])
        self.assertFalse(impact(s, "E1")["metrics"])

    def test_skill_package_contains_only_the_current_generic_skill(self):
        with zipfile.ZipFile(BASE / "dist/research-tree-v2.zip") as archive:
            files = archive.namelist()
            self.assertEqual(len(files), 13)
            self.assertEqual(len(set(files)), len(files))
            for name in files:
                self.assertRegex(
                    name,
                    r"^research-tree/(SKILL\.md|(?:agents|scripts|assets|references)/[\w.-]+)$",
                )
                self.assertEqual(archive.read(name), (BASE / name).read_bytes())
                self.assertNotRegex(
                    archive.read(name).decode(),
                    r"[\u3400-\u9fff]|/(?:Users|home)/|file://",
                )

    def test_operations_guide_examples(self):
        guide = (BASE / "research-tree/references/operations.md").read_text(encoding="utf-8")
        config, grow, merge = [
            json.loads(body) for body in re.findall(r"```json\n(.*?)\n```", guide, re.S)
        ]
        self.assertEqual(config, {"roadmap": "logs/roadmap"})
        with TemporaryDirectory() as tmp:
            from store import initial_events

            root = Path(tmp).resolve()
            initial = initial_events(
                "Practice", "Compare designs", "Synthetic", "Test", "Which distance?", "Compare"
            )
            initial.append(dict(op="bud", id="B123", node="M1", text="What if the dart just slides farther?"))
            transact(root, initial, create=True, confirm="G1")
            transact(root, grow)
            (root / "sample.txt").write_text("Synthetic test input", encoding="utf-8")
            transact(
                root,
                [
                    dict(
                        op="evidence",
                        id="E1",
                        node="D1",
                        plan="P1",
                        title="Sample",
                        result="The glider leads at first contact",
                        path="sample.txt",
                        scope="Synthetic",
                    )
                ],
            )
            transact(root, merge)
            final = publish(root, check=True)
            self.assertEqual(final["focus"], "M2")
            self.assertEqual(final["nodes"]["D1"]["state"], "merged")


if __name__ == "__main__":
    unittest.main()
