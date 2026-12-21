"""Project-local research graph. Only earlier evidence can support later evidence."""
import hashlib
import json
import math
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

# Earlier V2 ledgers stored these two terminal labels in the original UI language.
LEGACY_FOCUS = {"\u6682\u505c": "Paused", "\u7ed3\u675f": "Finished"}
STATES = {
    "open": "Open",
    "current": "Current",
    "done": "Done",
    "hold": "Deferred",
    "stopped": "Stopped",
    "merged": "Merged",
}
OPS = {
    # Required and optional keys. Extra keys are errors: a typo must not drop evidence.
    "init": ("project title interval zone example", ""),
    "goal": ("id title limits basis", ""),
    "node": ("id title question parents", "branch summary caption reopens seed"),
    "describe": ("node summary", "title caption"),
    "plan": ("id node hypothesis test expect accept reject", ""),
    "evidence": ("id node title result scope path", "depends plan method preview"),
    "relocate": ("evidence path reason", ""),
    "flag": ("evidence reason", ""),
    "clear": ("evidence reason", ""),
    "decide": ("node state reason sources", "into reopen"),
    "review": ("id goal title reason test trigger focus", "due sources"),
    "bud": ("id node text", ""),
    "tend": ("bud action reason", "target sources"),
    "fruit": ("id node title value review sources", ""),
    "seed": ("id fruit question test", ""),
    "metric": ("id evidence name value unit context label", "baseline direction"),
    "cost": ("id evidence name value unit", "note"),
}
GROUP = {
    "node": "nodes",
    "plan": "plans",
    "evidence": "evidence",
    "metric": "metrics",
    "cost": "costs",
    "goal": "goals",
    "bud": "buds",
    "review": "reviews",
    "fruit": "fruits",
    "seed": "seeds",
}
ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,47}")
IMMUTABLE = {"stopped", "merged"}


def need(ok, message):
    if not ok:
        raise ValueError(message)


def parse(text):
    def unique(items):
        d = dict(items)
        need(len(items) == len(d), "Duplicate JSON key")
        return d

    return json.loads(text, object_pairs_hook=unique)


def require_text(v, label):
    need(isinstance(v, str) and v.strip() and "\0" not in v, f"{label} must be nonempty text")


def valid_id(v):
    return (
        isinstance(v, str)
        and ID.fullmatch(v)
        and v not in {"constructor", "prototype", "toString", "valueOf"}
    )


def check_fields(event):
    need(isinstance(event, dict), "Each record must be a JSON object")
    op = event.get("op")
    need(isinstance(op, str) and op in OPS, f"Unknown operation {op}")
    required, extra = (set(s.split()) for s in OPS[op])
    need(required <= event.keys(), f"{op} is missing {sorted(required - event.keys())}")
    unknown = set(event) - required - extra - {"op"}
    need(not unknown, f"{op} has unknown fields {sorted(unknown)}")
    for k, v in event.items():
        if k in ("parents", "sources", "depends"):
            need(
                isinstance(v, list) and all(valid_id(x) for x in v) and len(v) == len(set(v)),
                f"{k} must be a list of unique IDs",
            )
        elif k in ("preview", "example", "branch"):
            need(type(v) is bool, f"{k} must be a boolean")
        elif k == "interval":
            need(
                type(v) is int and 0 < v <= 3650,
                "The review interval must be between 1 and 3650 days",
            )
        elif k == "value" and op in ("metric", "cost"):
            need(
                type(v) in (int, float) and abs(v) <= 1e100 and math.isfinite(v),
                "Expected a finite number",
            )
        elif k in (
            "id",
            "node",
            "goal",
            "evidence",
            "review",
            "fruit",
            "bud",
            "into",
            "target",
            "seed",
            "reopens",
            "plan",
            "baseline",
            "project",
        ):
            need(valid_id(v), f"{k} is not a valid ID")
        else:
            require_text(v, k)


def roadmap_dir(root):
    """Keep evidence rooted at the project even when it has a dedicated logs directory."""
    config = root / ".research-tree.json"
    default = root / "roadmap"
    need(not config.is_symlink(), "The project configuration cannot be a symlink")
    if not config.exists():
        return default
    need(config.is_file() and config.stat().st_size <= 4096, "Invalid Research Tree configuration")
    settings = parse(config.read_text(encoding="utf-8"))
    need(
        isinstance(settings, dict) and set(settings) == {"roadmap"},
        "The configuration accepts exactly one roadmap path",
    )
    require_text(settings["roadmap"], "roadmap")
    parts = settings["roadmap"].split("/")
    need(
        parts[-1] == "roadmap"
        and all(
            part and not part.startswith(".") and "\\" not in part and ":" not in part
            for part in parts
        ),
        "Use a relative project path ending in roadmap",
    )
    parent = root
    for part in parts[:-1]:
        parent = parent / part
        need(
            parent.is_dir() and not parent.is_symlink(),
            "Roadmap parent directories must exist and cannot be symlinks",
        )
    folder = parent / "roadmap"
    need(
        folder == default or not (default / "tree.md").exists(),
        "An existing research tree was found in the project root. Check the configured location.",
    )
    return folder


def get_file(root, name):
    require_text(name, "path")
    p = Path(name)
    need(
        not p.is_absolute() and ".." not in p.parts and "\\" not in name and p.parts,
        "Use a path inside this project",
    )
    dest = (root / p).resolve()
    need(dest.is_relative_to(root) and dest != root, "Evidence path is outside the project")
    rel = dest.relative_to(root)
    need(
        not any(c.startswith(".") for c in rel.parts)
        and not (
            dest.name in ("tree.md", "README.md", "index.html") and dest.parent == roadmap_dir(root)
        ),
        "Hidden files and generated roadmap views cannot serve as evidence",
    )
    need(dest.is_file(), f"Evidence file not found {name}")
    return dest


def digest_file(p):
    with p.open("rb") as f:
        h = hashlib.sha256()
        for chunk in iter(lambda: f.read(262144), b""):
            h.update(chunk)
    return h.hexdigest()


def iso_day(s):
    return date.fromisoformat(s)


def timezone(name):
    try:
        return ZoneInfo(name)
    except ZoneInfoNotFoundError as exc:
        raise ValueError(f"Time zone unavailable {name}") from exc


def day(state, stamp):
    return datetime.fromisoformat(stamp).astimezone(timezone(state["config"]["zone"])).date()


def empty():
    return {
        **{name: {} for name in GROUP.values()},
        "decisions": [],
        "changes": [],
        "flags": {},
        "config": {},
        "focus": None,
        "trunk": None,
    }


def replay_one(s, event, stamp, seq):
    """The log, not the HTML, decides history. All metadata is added here."""
    rec = dict(event)
    sha = rec.pop("sha256", None) if rec.get("op") in ("evidence", "relocate") else None
    check_fields(rec)
    op = rec.pop("op")
    rec.update(at=stamp, rev=seq)
    nodes, evidence = s["nodes"], s["evidence"]
    ident = rec.get("id")
    if op in GROUP:
        need(ident not in s[GROUP[op]], f"{op} ID already exists {ident}")
    if op == "init":
        need(not s["config"], "Already initialized")
        timezone(rec["zone"])
        s["config"] = rec
        return
    need(s["config"], "The first record must be init")
    if "node" in rec:
        need(rec["node"] in nodes, f"Unknown node {rec['node']}")
    for k in ("sources", "depends"):
        for source in rec.get(k, []):
            need(source in evidence, f"Unknown evidence or cyclic dependency {source}")
    if "evidence" in rec:
        need(rec["evidence"] in evidence, "Unknown evidence")
    if op == "goal":
        need(
            ident == f"G{len(s['goals']) + 1}",
            "Append goal versions in sequence, starting with G1 and G2",
        )
    elif op == "node":
        parents = rec["parents"]
        need(bool(parents) == bool(nodes), "Only the root can have no parents")
        for p in parents:
            need(p in nodes, f"Node {p} is undefined or creates a cycle")
            need(
                nodes[p]["state"] != "stopped",
                "To revisit a stopped branch, create a new node from the original question and use reopens",
            )
        if "reopens" in rec:
            origin = nodes.get(rec["reopens"])
            need(
                origin and origin["state"] in {"stopped", "hold"},
                "Only stopped or deferred research can be reopened",
            )
        if "seed" in rec:
            seed = s["seeds"].get(rec["seed"])
            need(seed and not seed.get("sprout"), "The seed is missing or has already sprouted")
            seed["sprout"] = ident
        if rec.setdefault("branch", False):
            need(parents, "The main path must start at the root")
        else:
            need(
                not nodes or s["trunk"] in parents,
                "Each main node must follow the preceding main node",
            )
            s["trunk"] = ident
        rec["state"] = "open"
    elif op == "describe":
        # Revise the wording by appending a record. The original question,
        # ancestry, decisions and sources stay exactly as they were.
        node = nodes[rec["node"]]
        labels = {k: rec[k] for k in ("title", "caption", "summary") if k in rec}
        need(any(node.get(k) != v for k, v in labels.items()), "The node text has not changed")
        node.update(labels)
    elif op == "plan":
        need(
            nodes[rec["node"]]["state"] in ("open", "hold"),
            "Open a node for a new test before recording a hypothesis",
        )
    elif op == "evidence":
        need(isinstance(sha, str) and re.fullmatch("[a-f0-9]{64}", sha), "Evidence has no checksum")
        rec["sha256"] = sha
        rec.setdefault("depends", [])
        if "plan" in rec:
            plan = s["plans"].get(rec["plan"])
            need(plan and plan["node"] == rec["node"], "This plan belongs to a different node")
            need(
                plan["rev"] < seq,
                "Publish the plan in a separate batch before recording observations",
            )
    elif op == "relocate":
        original = evidence[rec["evidence"]]
        need(
            sha == original["sha256"],
            "Archived content differs from the original evidence. Save it as new evidence.",
        )
        need(original["path"] != rec["path"], "The evidence path has not changed")
        if original.get("preview"):
            need(
                Path(original["path"]).suffix.lower() == Path(rec["path"]).suffix.lower(),
                "Keep the file extension when archiving evidence with a preview",
            )
        move = dict(rec, previous=original["path"])
        original.setdefault("locations", []).append(move)
        original["path"] = rec["path"]
        s["changes"].append(dict(move, op=op))
    elif op in ("flag", "clear"):
        key = rec["evidence"]
        need((key in s["flags"]) == (op == "clear"), "The review flag has not changed")
        if op == "flag":
            s["flags"][key] = rec["reason"]
        else:
            del s["flags"][key]
        s["changes"].append(dict(rec, op=op))
    elif op == "decide":
        node = nodes[rec["node"]]
        need(
            node["state"] not in IMMUTABLE,
            "Keep stopped and merged paths intact. Reopen with a new node.",
        )
        state = rec["state"]
        need(state in {"done", "stopped", "hold", "merged", "open"}, "Unknown decision state")
        need(rec["sources"] or state in {"hold", "open"}, "A formal decision requires evidence")
        if state == "stopped":
            need("reopen" in rec, "Specify when to reopen a stopped branch")
            need(
                node["branch"] and not any(node["id"] in n["parents"] for n in nodes.values()),
                "This node is on the main path or has children. Record a new direction in a review and preserve existing forks.",
            )
        if state == "merged":
            dest = nodes.get(rec.get("into"))
            need(
                node["branch"] and dest and not dest["branch"] and node["id"] in dest["parents"],
                "A merge requires a main node with this branch as a direct parent",
            )
        else:
            need("into" not in rec, "Only a merge may specify into")
        s["decisions"].append(rec)
        node["state"], node["decision"] = state, rec
    elif op == "review":
        focus = rec["focus"] = LEGACY_FOCUS.get(rec["focus"], rec["focus"])
        need(rec["goal"] == next(reversed(s["goals"]), None), "Review the latest goal")
        need(
            focus in nodes or focus in {"Paused", "Finished"},
            "The review must identify a valid next step",
        )
        d = day(s, stamp)
        rec.setdefault("due", (d + timedelta(days=s["config"]["interval"])).isoformat())
        need(iso_day(rec["due"]) > d, "The next review date must be later than this one")
        s["focus"] = focus
    elif op == "bud":
        need(len(rec["text"]) <= 500, "Keep a bud to 500 characters or fewer")
        rec.update(action="new", history=[])
    elif op == "tend":
        bud = s["buds"].get(rec["bud"])
        need(
            bud and bud["action"] in ("new", "sleep"),
            "The bud has already been handled or does not exist",
        )
        action = rec["action"]
        need(action in ("linked", "grown", "sleep", "answered", "withdrawn"), "Unknown action")
        if action in ("linked", "grown"):
            need(rec.get("target") in nodes, "Specify the node receiving the bud")
            if action == "grown":
                need(
                    nodes[rec["target"]]["rev"] >= bud["rev"] and rec["target"] != bud["node"],
                    "Use linked for an existing node",
                )
        else:
            need("target" not in rec, "This action cannot specify a target node")
        if action == "answered":
            need(rec.get("sources"), "An answer requires evidence")
        bud["action"] = action
        bud["history"].append(rec)
    elif op == "fruit":
        need(
            rec["review"] in s["reviews"] and rec["sources"],
            "Link fruit to a review and supporting evidence",
        )
    elif op == "seed":
        need(rec["fruit"] in s["fruits"], "Record the fruit first")
    elif op in ("metric", "cost"):
        rec["node"] = evidence[rec["evidence"]]["node"]
        if op == "cost":
            need(rec["value"] >= 0, "Resource use cannot be negative")
        else:
            rec.setdefault("direction", "neutral")
            need(rec["direction"] in ("lower", "higher", "neutral"), "Invalid metric direction")
            if "baseline" in rec:
                base = s["metrics"].get(rec["baseline"])
                need(
                    base
                    and all(rec[k] == base[k] for k in ("unit", "name", "context", "direction")),
                    "Baseline and metric must share a name, unit, context and direction",
                )
                rec["delta"] = rec["value"] - base["value"]
    if op in GROUP:
        s[GROUP[op]][ident] = rec


def consistent(s):
    need(
        s["goals"] and s["nodes"] and s["reviews"], "Missing goal, root question or initial review"
    )
    latest = next(reversed(s["reviews"].values()))
    need(latest["goal"] == next(reversed(s["goals"])), "Review a goal update in the same batch")
    if s["focus"] in s["nodes"]:
        node = s["nodes"][s["focus"]]
        need(
            node["state"] == "open",
            "The current question is closed. Add a review to choose the next question or pause.",
        )


def inspect_evidence(s, root):
    """Annotate a fresh read model only. A route edge does not imply reliance."""
    errors, cache = {}, {}
    for ident, e in s["evidence"].items():
        problem = []
        if ident in s["flags"]:
            problem.append(s["flags"][ident])
        try:
            path = get_file(root, e["path"])
            if path not in cache:
                cache[path] = digest_file(path)
            if cache[path] != e["sha256"]:
                problem.append("File contents changed")
            elif e.get("preview"):
                with path.open("rb") as f:
                    e["excerpt"] = f.read(15000).decode("utf-8", errors="replace")
                e["truncated"] = path.stat().st_size > 15000
        except (OSError, ValueError, RuntimeError):
            problem.append("Source file missing or unreadable")
        inherited = [k for k in e["depends"] if k in errors]
        if inherited:
            problem.append("Dependency needs review " + ", ".join(inherited))
        if problem:
            errors[ident] = problem
    s["risks"] = errors
    for key in ("decisions", "reviews", "fruits", "metrics", "costs"):
        rows = s[key] if key == "decisions" else s[key].values()
        for row in rows:
            source = row.get("sources", [row.get("evidence")])
            if "baseline" in row:
                source = source + [s["metrics"][row["baseline"]]["evidence"]]
            row["risks"] = [k for k in source if k in errors]
    for seed in s["seeds"].values():
        seed["risks"] = s["fruits"][seed["fruit"]]["risks"]
    for node in s["nodes"].values():
        node["risks"] = node.get("decision", {}).get("risks", [])
        if node["id"] == s["focus"]:
            node["state"] = "current"
    for bud in s["buds"].values():
        for t in bud["history"]:
            t["risks"] = [k for k in t.get("sources", []) if k in errors]
        bud["risks"] = list(dict.fromkeys(k for t in bud["history"] for k in t["risks"]))
    return s


def impact(s, source):
    """Trace a single counterfactual without mutating the evidence flags."""
    need(source in s["evidence"], "Unknown evidence")
    affected = {source}
    result = {"source": source, "downstream": []}
    for key, e in s["evidence"].items():
        if affected.intersection(e["depends"]):
            affected.add(key)
            result["downstream"].append(key)
    result["decisions"] = [
        dict(node=d["node"], rev=d["rev"])
        for d in s["decisions"]
        if affected.intersection(d["sources"])
    ]
    for group in ("reviews", "fruits"):
        result[group] = [
            key for key, r in s[group].items() if affected.intersection(r.get("sources", []))
        ]
    result["metrics"] = [
        key
        for key, m in s["metrics"].items()
        if m["evidence"] in affected
        or ("baseline" in m and s["metrics"][m["baseline"]]["evidence"] in affected)
    ]
    result["costs"] = [key for key, r in s["costs"].items() if r["evidence"] in affected]
    result["seeds"] = [key for key, r in s["seeds"].items() if r["fruit"] in result["fruits"]]
    result["buds"] = [
        key
        for key, b in s["buds"].items()
        if any(affected.intersection(t.get("sources", [])) for t in b["history"])
    ]
    return result
