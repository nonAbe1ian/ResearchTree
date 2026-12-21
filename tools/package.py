"""Bundle only the installable Skill, then test it outside the checkout."""
import json
import os
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
SKILL = BASE / "research-tree"
FILES = """
SKILL.md agents/openai.yaml references/operations.md
scripts/tree.py scripts/model.py scripts/server.py scripts/store.py
assets/index.html assets/theme.css assets/app.js assets/growth.js assets/landscape.js assets/routes.js
""".split()


def build():
    target = BASE / "dist/research-tree-v2.zip"
    target.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as name:
        root = Path(name)
        tmp = root / target.name
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED) as handle:
            for f in sorted(FILES):
                data = (SKILL / f).read_bytes()
                info = zipfile.ZipInfo("research-tree/" + f, date_time=(2026, 12, 20, 0, 0, 0))
                info.external_attr = 0o100644 << 16
                handle.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        with zipfile.ZipFile(tmp) as handle:
            if handle.testzip():
                raise ValueError("Damaged archive")
            handle.extractall(root)
        sample = root / "quick start"
        sample.mkdir()

        def run(*args):
            return subprocess.check_output(
                [
                    sys.executable,
                    "-E",
                    "-s",
                    "-B",
                    str(root / "research-tree/scripts/tree.py"),
                    *args,
                ],
                cwd=sample,
                text=True,
            )

        run(
            "init",
            "--title",
            "Standalone project",
            "--goal",
            "Record observations",
            "--limits",
            "Local verification",
            "--basis",
            "Test",
            "--question",
            "Can it open independently?",
            "--test",
            "Generate the page",
            "--confirm-goal",
            "G1",
        )
        run("bud", "M1", "Take another look")
        run("check")
        page = (sample / "roadmap/index.html").read_text(encoding="utf-8")
        required = (
            "Take another look",
            "const Growth =",
            "const Landscape =",
            "const Routes =",
            "Play growth",
        )
        if not all(item in page for item in required) or "data:image/webp;base64" in page:
            raise ValueError("Missing embedded data")
        packet = json.loads(page.split('id="payload">', 1)[1].split("</script>", 1)[0])
        tree = packet["tree"]
        if (
            packet["examples"] or packet["web"] or tree["config"]["example"]
            or tree["config"]["title"] != "Standalone project"
            or list(tree["nodes"]) != ["M1"] or tree["evidence"]
            or [b["text"] for b in tree["buds"].values()] != ["Take another look"]
        ):
            raise ValueError("Unexpected project data in the installed skill")
        os.replace(tmp, target)
    print(f"{target.name} · {len(FILES)} files · {target.stat().st_size} bytes · isolated smoke OK")


if __name__ == "__main__":
    build()
