"""Append in complete transactions, then publish reproducible read-only views."""
import hashlib
import json
import os
import re
import tempfile
import uuid
from contextlib import contextmanager, nullcontext
from datetime import datetime, timezone
from pathlib import Path

from model import (
    STATES,
    check_fields,
    consistent,
    digest_file,
    empty,
    get_file,
    inspect_evidence,
    need,
    parse,
    replay_one,
    roadmap_dir,
)

ASSETS = Path(__file__).resolve().parents[1] / "assets"
HEADER = "# Research Tree · 2\n\nAppend in batches. See the [progress summary](README.md).\n"
# Keep the original V2 preamble readable without rewriting old ledgers.
LEGACY_HEADER = "# Research Tree \xb7 2\n\n\u6309\u6279\u6b21\u8ffd\u52a0\u3002\u67e5\u770b\u6458\u8981\u8bf7\u6253\u5f00 [\u7814\u7a76\u8fdb\u5ea6](README.md)\u3002\n"
ENTRY = re.compile(r"\n## (\d+) · (\S+) · ([a-f0-9]{64})\n\n```json\n(.+?)\n```\n", re.S)
WEB_OPS = {"bud", "fruit", "seed"}
TEXT_TYPES = (".txt", ".csv", ".md", ".log", ".json")


class Conflict(ValueError):
    pass


def dump(x, pretty=False):
    return json.dumps(
        x,
        ensure_ascii=False,
        allow_nan=False,
        indent=2 if pretty else None,
        separators=None if pretty else (",", ":"),
    )


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def hash_for(previous, seq, time, data):
    return hashlib.sha256(f"{previous} {seq} {time}\n{data}".encode()).hexdigest()


def read_ledger(text):
    header = LEGACY_HEADER if text.startswith(LEGACY_HEADER) else HEADER
    need(text.startswith(header), "Invalid ledger format or version")
    state = empty()
    previous, seq, offset = "-", 0, len(header)
    while offset < len(text):
        m = ENTRY.match(text, offset)
        need(m, f"Batch {seq+1} has an invalid format or boundary")
        num, when, digest, body = m.groups()
        seq += 1
        need(
            str(seq) == num and digest == hash_for(previous, seq, when, body),
            f"Batch {seq} was modified. Restore it from a backup or version control.",
        )
        need(datetime.fromisoformat(when).tzinfo, "Timestamps must include a time zone")
        batch = parse(body)
        need(
            isinstance(batch, list) and batch and all(isinstance(e, dict) for e in batch),
            "Expected a batch of records",
        )
        for event in batch:
            replay_one(state, event, when, seq)
        consistent(state)
        previous, offset = digest, m.end()
    need(seq, "Empty ledger")
    state.update(revision=seq, head=previous)
    return state


def output_paths(root):
    folder = roadmap_dir(root)
    need(
        not folder.is_symlink() and folder.is_dir(), "Roadmap directory not found for this project"
    )
    paths = [folder / name for name in ("tree.md", "README.md", "index.html")]
    need(not any(p.is_symlink() for p in paths), "Output paths cannot be symlinks")
    return paths


@contextmanager
def locked(root, create=False):
    directory = roadmap_dir(root)
    if create:
        directory.mkdir(exist_ok=True)
    output_paths(root)
    # Every author re-reads the last transaction while holding the project lock.
    fd = os.open(
        directory / ".tree.lock", os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0), 0o600
    )
    try:
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(fd, msvcrt.LK_LOCK, 1)
        else:
            import fcntl

            fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def atomic(path, content):
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, suffix=".tmp", delete=False
    ) as f:
        tmp = Path(f.name)
        try:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.replace(tmp, path)
        finally:
            if tmp.exists():
                tmp.unlink()


def read(root):
    ledger, _, _ = output_paths(root)
    need(
        ledger.is_file(),
        "This tree is not initialized. Check the project path if you expected an existing tree.",
    )
    return inspect_evidence(read_ledger(ledger.read_text(encoding="utf-8")), root)


def md(value):
    """Keep imported text literal, including links and embedded HTML."""
    return re.sub(r"([\\`*_{}\[\]<>#!|~&])", r"\\\1", " ".join(str(value).splitlines()))


def index_text(s):
    def focus_label(key):
        return f"Next {key}" if key in s["nodes"] else key

    def risk(row):
        keys = row.get("risks", s["risks"].get(row.get("id")))
        return "**Needs review** " if keys else ""

    goal = next(reversed(s["goals"].values()))
    review = next(reversed(s["reviews"].values()))
    out = [
        f"# {md(s['config']['title'])} · Research progress",
        "",
        "[Research tree and roadmap](index.html) · [Event history](tree.md)",
        "",
        f"**{goal['id']}** · {md(goal['title'])}",
        "",
        md(goal["limits"]),
        "",
        f"{risk(review)}**{focus_label(s['focus'])}** · {md(review['test'])}",
        "",
        f"Next review {review['due']}",
        "",
    ]
    if s["config"]["example"]:
        out.extend(["Example project.", ""])
    if s["risks"]:
        out.extend(["## Needs review", ""])
        for k, reasons in s["risks"].items():
            out.append(f"- {k} · {md(' / '.join(reasons))}")
        out.append("")
    out.extend(["## Research path", ""])
    for n in s["nodes"].values():
        d = n.get("decision")
        out += [
            f"### {n['id']} · {md(n['title'])} · {STATES[n['state']]}",
            "",
            "From " + ", ".join(n["parents"]) if n["parents"] else "Starting question",
            "",
            md(n["question"]),
            "",
        ]
        if n.get("summary"):
            out += [risk(n) + md(n["summary"]), ""]
        if d:
            out += [
                risk(d)
                + md(d["reason"])
                + (" · " + " ".join(d["sources"]) if d["sources"] else ""),
                "",
            ]
            if d.get("reopen"):
                out += ["Reopening criteria · " + md(d["reopen"]), ""]
            if d.get("into"):
                out += ["Merged into " + d["into"], ""]
    for group, title, keys in [
        ("buds", "Buds", "node text action"),
        ("fruits", "Fruit", "node title value"),
        ("seeds", "Seeds", "fruit question test"),
        ("plans", "Advance plans", "node hypothesis test expect accept reject"),
        ("metrics", "Metrics", "label name value unit context evidence"),
        ("costs", "Resources", "name value unit evidence"),
        ("evidence", "Evidence", "node title scope result path"),
    ]:
        if s[group]:
            out += [f"## {title}", ""]
            for item in s[group].values():
                values = " · ".join(md(item[k]) for k in keys.split())
                warn = risk(item)
                if group == "metrics" and "baseline" in item:
                    values += f" · Change from {item['baseline']} {item['delta']:+.6g}"
                if group == "buds" and item["history"]:
                    t = item["history"][-1]
                    values += " · " + md(t["reason"])
                    if t.get("target"):
                        values += " · " + t["target"]
                if group == "fruits":
                    values += " · " + item["review"] + " · " + " ".join(item["sources"])
                out.append(f"- {item['id']} · {warn}{values}")
            out.append("")
    out += ["## Reviews", ""]
    for review in reversed(s["reviews"].values()):
        out += [
            f"### {risk(review)}{review['id']} · {md(review['title'])}",
            "",
            risk(review) + md(review["reason"]),
            "",
            f"{focus_label(review['focus'])} · {md(review['test'])}",
            "",
            f"Early review trigger · {md(review['trigger'])}",
            "",
            f"Next review {review['due']}",
            "",
        ]
    return "\n".join(out)


def for_html(data):
    return dump(data).replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")


def examples_list(root):
    """Static, explicitly enabled gallery links. No reading other projects."""
    path = roadmap_dir(root) / "examples.json"
    if not path.is_file():
        return []
    need(not path.is_symlink() and path.stat().st_size < 5000, "Invalid example catalog")
    entries = parse(path.read_text(encoding="utf-8"))
    need(isinstance(entries, list), "The example catalog must be an array")
    for item in entries:
        need(
            isinstance(item, dict)
            and set(item) == {"name", "url"}
            and isinstance(item["name"], str)
            and isinstance(item["url"], str)
            and re.fullmatch(
                r"(?:\.\./){1,3}(?:examples/[A-Za-z0-9_-]+/)?roadmap/index\.html", item["url"]
            ),
            "Examples must link to standalone local pages",
        )
    return entries


def render(s, web=None, examples=None):
    page = (ASSETS / "index.html").read_text(encoding="utf-8")
    for source in ("theme.css", "growth.js", "landscape.js", "routes.js", "app.js"):
        slot = "<!--" + source + "-->"
        need(page.count(slot) == 1, f"Template is missing {source}")
        page = page.replace(slot, (ASSETS / source).read_text(encoding="utf-8"))
    need(page.count("<!--snapshot-->") == 1, "Template has no data slot")
    return page.replace("<!--snapshot-->", for_html(dict(tree=s, web=web, examples=examples)))


def views(s, root):
    return index_text(s), render(s, examples=examples_list(root))


def publish(root, check=False):
    with nullcontext() if check else locked(root):
        s = read(root)
        paths = output_paths(root)
        for p, content in zip(paths[1:], views(s, root)):
            if not p.exists() or p.read_text(encoding="utf-8") != content:
                need(
                    not check,
                    f"{p.name} is out of date. Run build first. Evidence to review {', '.join(s['risks']) or 'None'}",
                )
                atomic(p, content)
    return s


def packet_events(s, packet):
    need(
        isinstance(packet, dict)
        and packet.get("format") == "research-tree/2"
        and packet.get("project") == s["config"]["project"],
        "This patch belongs to another project",
    )
    events = packet.get("events")
    need(
        isinstance(events, list) and 0 < len(events) <= 100, "A patch must contain 1 to 100 records"
    )
    pending = []
    for ev in events:
        need(
            isinstance(ev, dict) and isinstance(ev.get("op"), str) and ev["op"] in WEB_OPS,
            "The browser accepts only buds, fruit and seeds",
        )
        check_fields(ev)
        need(len(dump(ev)) <= 5000, "Record too long")
        group = {"bud": "buds", "fruit": "fruits", "seed": "seeds"}[ev["op"]]
        old = s[group].get(ev["id"])
        if old is not None:
            need(
                all(old.get(k) == v for k, v in ev.items() if k != "op"),
                "A different record already uses that ID",
            )
        else:
            pending.append(ev)
    return pending


def transact(
    root,
    events=None,
    *,
    confirm=None,
    create=False,
    base=None,
    packet=None,
    when=None,
    dry_run=False,
):
    with locked(root, create):
        ledger, summary, html = output_paths(root)
        if create:
            need(
                not any(p.exists() for p in (ledger, summary, html)),
                "A roadmap already exists. Original files preserved.",
            )
            text = HEADER
            seq, previous = 1, "-"
        else:
            text = ledger.read_text(encoding="utf-8")
            s = read_ledger(text)
            seq, previous = s["revision"] + 1, s["head"]
            if packet is not None:
                events = packet_events(s, packet)
                if not events:
                    return inspect_evidence(s, root)
            if base is not None and base != previous:
                raise Conflict(
                    "Another update was saved. Your draft is intact. Reload, check the changes and retry."
                )
        need(isinstance(events, list) and events, "Records cannot be empty")
        batch, goals = [], []
        for event in events:
            check_fields(event)
            ev = dict(event)
            if ev["op"] in ("evidence", "relocate"):
                p = get_file(root, ev["path"])
                if ev.get("preview"):
                    need(
                        p.suffix.lower() in TEXT_TYPES,
                        f"{ev['path']} cannot be previewed. Omit preview or use {', '.join(TEXT_TYPES)}",
                    )
                ev["sha256"] = digest_file(p)
            elif ev["op"] == "goal":
                goals.append(ev["id"])
            batch.append(ev)
        if goals:
            need(
                len(goals) == 1 and confirm == goals[0],
                f"Confirm the basis for the goal change and pass --confirm-goal {goals[0]}",
            )
        body = dump(batch, pretty=True)
        time = when or stamp()
        head = hash_for(previous, seq, time, body)
        text += f"\n## {seq} · {time} · {head}\n\n```json\n{body}\n```\n"
        s = inspect_evidence(read_ledger(text), root)
        for ev in batch:
            if ev["op"] == "clear":
                need(
                    ev["evidence"] not in s["risks"],
                    "The source or a dependency still has issues. Cannot clear the flag.",
                )
            op = ev["op"]
            risks = []
            if op in {"fruit", "seed", "metric", "cost"}:
                risks = s[op + "s"][ev["id"]]["risks"]
            elif op == "node" and "seed" in ev:
                risks = s["seeds"][ev["seed"]]["risks"]
            elif op == "evidence":
                risks = [k for k in ev.get("depends", []) if k in s["risks"]]
            elif (op == "decide" and ev["state"] not in ("hold", "open")) or op == "tend":
                risks = [k for k in ev.get("sources", []) if k in s["risks"]]
            need(
                not risks,
                f"{op} references evidence that needs review {', '.join(risks)}. Check the sources first.",
            )
        text_index, page = views(s, root)
        if not dry_run:
            atomic(ledger, text)
            try:
                atomic(summary, text_index)
                atomic(html, page)
            except OSError as exc:
                raise ValueError(
                    "History saved, but the views could not be built. Run build without resubmitting."
                ) from exc
        return s


def initial_events(
    title,
    goal,
    limits,
    basis,
    question,
    test,
    interval=7,
    zone="Asia/Shanghai",
    example=False,
    project=None,
):
    return [
        dict(
            op="init",
            project=project or "P" + uuid.uuid4().hex,
            title=title,
            interval=interval,
            zone=zone,
            example=example,
        ),
        dict(op="goal", id="G1", title=goal, limits=limits, basis=basis),
        dict(op="node", id="M1", title="First question", question=question, parents=[]),
        dict(
            op="review",
            id="R1",
            goal="G1",
            title="Choose the first test",
            reason=question,
            focus="M1",
            test=test,
            trigger="Counterevidence, a problem with a source or a need to reconsider the direction",
        ),
    ]
