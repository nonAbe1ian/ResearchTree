"""Loopback editor. No filesystem browsing or executable commands."""
import secrets
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Timer
from urllib.parse import urlsplit

from model import need
from store import Conflict, dump, parse, read, render, transact


def listener(paths, port=0):
    token = secrets.token_urlsafe(32)
    catalog = [{"name": title, "url": key} for key, (title, _) in paths.items()]

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, status, data, kind="application/json"):
            body = data.encode("utf-8") if kind == "text/html" else dump(data).encode("utf-8")
            self.send_response(status)
            for k, v in {
                "Content-Type": kind + "; charset=utf-8",
                "Cache-Control": "no-store",
                "Content-Length": str(len(body)),
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
                "Referrer-Policy": "no-referrer",
                "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; "
                "script-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; "
                "base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
            }.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def serve(self, write):
            host = "127.0.0.1:" + str(self.server.server_port)
            if self.headers.get("Host") != host:
                return self.reply(403, {"error": "Local access only"})
            path = urlsplit(self.path).path
            if path not in paths:
                return self.reply(404, {"error": "Page not found"})
            root = paths[path][1]
            try:
                if not write:
                    web = dict(token=token, projects=catalog, here=path)
                    return self.reply(200, render(read(root), web), "text/html")
                if (
                    self.headers.get("Origin") != "http://" + host
                    or self.headers.get("X-Tree-Token") != token
                    or self.headers.get_content_type() != "application/json"
                ):
                    return self.reply(403, {"error": "Reopen the local page before submitting"})
                length = int(self.headers.get("Content-Length", "0"))
                need(0 < length <= 512000, "Invalid request size")
                packet = parse(self.rfile.read(length).decode("utf-8"))
                need(
                    isinstance(packet, dict) and isinstance(packet.get("base"), str),
                    "Missing revision",
                )
                s = transact(root, packet=packet, base=packet["base"])
                return self.reply(200, s)
            except Conflict as exc:
                return self.reply(409, {"error": str(exc)})
            except (ValueError, OSError, RecursionError) as exc:
                return self.reply(400, {"error": str(exc)})

        def do_GET(self):
            self.serve(False)

        def do_POST(self):
            self.serve(True)

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def start(root, port, auto_open, examples):
    paths = {"/": (read(root)["config"]["title"], root)}
    if examples:
        import re

        for folder in sorted((root / "examples").glob("*/roadmap/tree.md")):
            project = folder.parent.parent.resolve()
            n = project.name
            if not re.fullmatch(r"[A-Za-z0-9_-]+", n):
                continue
            if project.is_relative_to(root) and (project / "roadmap/tree.md").is_file():
                cfg = read(project)["config"]
                if cfg["example"]:
                    paths["/examples/" + n + "/"] = (cfg["title"], project)
    with listener(paths, port) as srv:
        url = "http://127.0.0.1:" + str(srv.server_port) + "/"
        print(url, flush=True)
        print("Local editor only. Press Ctrl+C to exit.", flush=True)
        if auto_open:
            Timer(0.2, lambda: webbrowser.open(url)).start()
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
