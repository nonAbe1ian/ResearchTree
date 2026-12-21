# Working on Research Tree

This public repository develops the V2 skill and ships one fictional project, Paper flight lab. Keep the user-facing documentation and UI in English. Respond to the requester in their language.

## Protect private research

- Use only synthetic data in examples, fixtures, documentation, screenshots, animations, reports and release files. Never copy projects from the developer's machine, adjacent repositories, old commits, chat transcripts or browser drafts. Renaming or translating real records still discloses them.
- Keep local experiments and logs in an ignored `.build/` directory or an isolated temporary directory. Keep real projects outside this checkout. Never collect projects by scanning the workspace.
- Treat ledgers, generated HTML, evidence excerpts, exported JSON, screenshots, archives and Git metadata as potentially sensitive. Omit identifying paths, accounts, contact details, project names and links to private material. Use fictional placeholders in regression tests.
- Inspect the actual files to be committed and the contents of archives. Git ignore rules do not protect tracked files or old commits. If sensitive material is found, stop publication, explain the exposure without quoting the data and confirm the scope before changing remote visibility or rewriting history. Push or publish only with explicit authorization.

## Project layout and invariants

- `research-tree/` is the installable skill. Keep its Python runtime standard-library only, compatible with Python 3.9+ and system time zone data. The repository's `./tree` wrapper runs that same CLI. Pass `--project` before the command.
- `scripts/model.py` validates records and propagates evidence risks. `scripts/store.py` manages the ledger and generated views. `scripts/tree.py` provides the CLI. `scripts/server.py` serves the loopback editor. Keep host, origin, token, revision and write-operation checks intact.
- Preserve V2 ledger compatibility and append-only transactions. Validate changes with a dry run and the current head. Keep plans separate from later observations and distinguish question ancestry from evidence dependencies. Never edit a user's history to fix a generated view.
- `research-tree/assets/` contains the offline viewer. Tree and Roadmap use the same state. Keep pages self-contained, escape embedded data and test both narrow and desktop layouts. Keep `SKILL.md` and `references/operations.md` in sync with behavior.
- `tools/demo.py` defines the fictional data and stable demo project ID. `examples/paper-flight/` is its reproducible output. Run editing experiments in a new copy made with `python3 -B tools/demo.py --out .build/practice`. Never publish that working copy.

## Build and verify

Run from the repository root. After changing the viewer or renderer, regenerate the example views and standalone demo. After any skill change, rebuild the ZIP using the explicit file list in `tools/package.py`.

```sh
./tree --project examples/paper-flight build
python3 -B tools/demo.py
python3 -B tools/package.py
./tree --project examples/paper-flight check
python3 -B -m unittest discover -s tests -v
node tests/growth.cjs
node tests/browser.cjs
```

For a deliberate change to the fictional data, generate into a fresh directory with `tools/demo.py --out`, review the CSV and ledger, then replace only the four generated fixture files. Never hand-edit a checksum. Distribution tests compare those files and the standalone page against a fresh build and verify ZIP contents against source.

The browser tests use Playwright and a Chromium browser. Set `BROWSER_PATH` when necessary. Rebuild the demo before regenerating documentation media with `node tools/browser.cjs --docs` and `node tools/render_growth.cjs` (FFmpeg required). Review desktop and phone images before including them.

Before delivery, review `git status --short`, the diff and any staged paths. Verify that the only example is the generated paper flight project and that `dist/` contains only the standalone HTML and the generic skill ZIP. Report the checks run and any limitations.
