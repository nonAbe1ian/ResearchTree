#!/usr/bin/env python3
"""Manage a single project's research tree, Python 3.9+."""
import argparse
import sys
import uuid
from pathlib import Path

from model import day, impact, iso_day, need, roadmap_dir
from store import dump, initial_events, parse, publish, read, stamp, transact


def node_count(s):
    count = len(s["nodes"])
    return f"{count} node" if count == 1 else f"{count} nodes"


def inbox(s):
    g, r = (next(reversed(s[k].values())) for k in ("goals", "reviews"))
    n = s["nodes"].get(s["focus"])
    now = day(s, stamp())
    out = [
        f"{s['config']['title']} · {node_count(s)} · revision {s['revision']}",
        f"{g['id']} · {g['title']}",
        f"Constraints · {g['limits']}",
    ]
    if s["config"]["example"]:
        out.append("Example project.")
    if n:
        out += [f"Current {n['id']} · {n['title']} · {n['question']}"]
        for k in n["parents"]:
            p = s["nodes"][k]
            out.append(
                f"Upstream {k} · "
                + (p.get("decision", {}).get("reason") or p.get("summary") or p["title"])
            )
    else:
        out.append("Status · " + s["focus"])
    out += [
        f"Latest review {r['id']} · {r['reason']}",
        f"Next step · {r['test']}",
        f"{'Review due' if now>=iso_day(r['due']) else 'Next review'} {r['due']} · Early review trigger · {r['trigger']}",
    ]
    for k, risk in s["risks"].items():
        out.append(f"Needs review {k} · {' / '.join(risk)}")
    for k in ("nodes", "metrics", "costs", "fruits", "reviews", "seeds", "buds"):
        ids = [r["id"] for r in s[k].values() if r["risks"]]
        if ids:
            out.append(f"Affected {k} · " + ", ".join(ids))
    for b in s["buds"].values():
        if b["action"] in ("new", "sleep"):
            note = b["history"][-1]["reason"] if b["history"] else ""
            detail = " · " + note if note else ""
            out.append(f"Bud {b['id']} · {b['node']} · {b['action']} · {dump(b['text'])}{detail}")
    for p in s["plans"].values():
        if not any(e.get("plan") == p["id"] for e in s["evidence"].values()):
            out.append(f"Unverified {p['id']} · {p['node']} · {p['hypothesis']} · {p['test']}")
    for seed in s["seeds"].values():
        if not seed.get("sprout"):
            out.append(f"Seed {seed['id']} · {seed['question']}")
    return "\n".join(out) + "\nhead " + s["head"]


def load_json(name):
    return parse(sys.stdin.read() if name == "-" else Path(name).read_text(encoding="utf-8-sig"))


def main(args=None):
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument(
        "--project",
        type=Path,
        default=Path.cwd(),
        help="Project root, defaults to the current directory",
    )
    actions = a.add_subparsers(dest="op", required=True)
    init = actions.add_parser(
        "init", help="Create a goal, root question and first review in an empty roadmap"
    )
    for field in ("title", "goal", "limits", "basis", "question", "test"):
        init.add_argument("--" + field, required=True)
    init.add_argument("--confirm-goal", required=True, choices=["G1"])
    init.add_argument("--interval", type=int, default=7)
    init.add_argument("--zone", default="Asia/Shanghai")
    actions.add_parser("build", help="Rebuild the offline page and Markdown summary")
    actions.add_parser("check", help="Check the history, evidence fingerprints and generated views")
    status = actions.add_parser(
        "status", help="Resume context and inspect pending work and evidence risks"
    )
    status.add_argument("--json", action="store_true")
    status.add_argument("--node")
    risk = actions.add_parser(
        "impact", help="Trace the impact of invalid evidence without writing changes"
    )
    risk.add_argument("evidence")
    serve = actions.add_parser("serve", help="Start the local editor")
    serve.add_argument("--open", action="store_true")
    serve.add_argument("--port", type=int, default=0)
    serve.add_argument(
        "--examples", action="store_true", help="List standalone cases from the examples directory"
    )
    add = actions.add_parser(
        "apply", help="Append one or more JSON events. Use - for standard input."
    )
    add.add_argument("file")
    add.add_argument("--confirm-goal")
    add.add_argument("--base", help="Expected head to prevent stale writes")
    add.add_argument("--dry-run", action="store_true")
    bud = actions.add_parser("bud", help="Record an idea on a node")
    bud.add_argument("node")
    bud.add_argument("text")
    ingest = actions.add_parser(
        "import", help="Import a patch exported from this project's offline page"
    )
    ingest.add_argument("file")
    ingest.add_argument("--dry-run", action="store_true")
    opts = a.parse_args(args)
    root = opts.project.expanduser().resolve()
    need(root.is_dir(), "Project directory not found")
    if opts.op == "init":
        ev = initial_events(
            opts.title,
            opts.goal,
            opts.limits,
            opts.basis,
            opts.question,
            opts.test,
            opts.interval,
            opts.zone,
        )
        s = transact(root, ev, create=True, confirm=opts.confirm_goal)
    elif opts.op == "apply":
        data = load_json(opts.file)
        s = transact(
            root,
            data if isinstance(data, list) else [data],
            confirm=opts.confirm_goal,
            base=opts.base,
            dry_run=opts.dry_run,
        )
    elif opts.op == "import":
        s = transact(root, packet=load_json(opts.file), dry_run=opts.dry_run)
    elif opts.op == "bud":
        s = transact(
            root, [dict(op="bud", id="B" + uuid.uuid4().hex[:10], node=opts.node, text=opts.text)]
        )
    elif opts.op == "impact":
        print(dump(impact(read(root), opts.evidence), True))
        return 0
    elif opts.op == "status":
        s = read(root)
        for name in ("index.html", "README.md"):
            if not (roadmap_dir(root) / name).is_file():
                print(f"Missing view {name}. Run build to restore it.", file=sys.stderr)
        if opts.node:
            key = opts.node
            need(key in s["nodes"], "Unknown node")
            brief = {
                k: [e for e in s[k].values() if e.get("node") == key]
                for k in ("evidence", "metrics", "costs", "buds", "fruits", "plans")
            }
            for evidence in brief["evidence"]:
                evidence.pop("excerpt", None)
                evidence["risks"] = s["risks"].get(evidence["id"], [])
            brief.update(
                node=s["nodes"][key],
                head=s["head"],
                next=[n["id"] for n in s["nodes"].values() if key in n["parents"]],
            )
            print(dump(brief, True))
        else:
            print(dump(s, True) if opts.json else inbox(s))
        return 0
    elif opts.op == "serve":
        need(0 <= opts.port <= 65535, "Port out of range")
        from server import start

        start(root, opts.port, opts.open, opts.examples)
        return 0
    else:
        s = publish(root, opts.op == "check")
    label = "Dry run passed, no changes saved" if getattr(opts, "dry_run", False) else opts.op
    focus = "current " + s["focus"] if s["focus"] in s["nodes"] else s["focus"]
    print(
        f"{label} · {s['config']['title']} · revision {s['revision']} · {node_count(s)} · {focus}"
    )
    if s["risks"]:
        print("Needs review " + dump(s["risks"]), file=sys.stderr)
        if opts.op == "check":
            return 2
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, OverflowError, RecursionError) as e:
        sys.exit(str(e))
