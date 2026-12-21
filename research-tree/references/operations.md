# Operations and record formats · V2

The skill uses the Python 3.9+ standard library and system time zone data. Run commands from the project root. Adjust the path to the installed skill if needed. The following shell function keeps the project location explicit.

```sh
research_tree() { python3 -B "$HOME/.codex/skills/research-tree/scripts/tree.py" --project "$PWD" "$@"; }
research_tree init --title 'Paper flight practice' --goal 'Compare two paper airplane designs' \
  --limits 'Fictional exercise with three synthetic pairs' --basis 'Practice comparing endpoints' \
  --question 'Which distance represents a flight?' --test 'Compare first contact and final position' \
  --confirm-goal G1 --zone UTC --interval 7
research_tree status
research_tree status --node M1
research_tree status --json
research_tree bud M1 'What if the dart just slides farther?'
research_tree serve --open
```

This exercise creates a separate practice project with its own ID. For a real project, replace the example goal, limits and basis with the confirmed scope. Use `init` only for a new project. It creates G1, M1 and R1. The default zone is `Asia/Shanghai` and the review interval is seven days. The reminder appears when the project is opened. No background scheduler runs.

`serve` listens only on the local loopback address. It chooses a temporary port unless you pass `--port`. Press **Ctrl+C** to stop it. Opening the HTML file directly puts the page in offline mode. Export any drafts and run `research_tree import records.json --dry-run` followed by `research_tree import records.json` in the same project. Repeating an import skips identical records with the same IDs. Exports from other projects are rejected. The browser can write buds, fruit and seeds.

`roadmap/tree.md` is the append-only ledger. Each batch contains a JSON block and a checksum that incorporates the preceding batch. Rebuild `README.md` and `index.html` with `research_tree build`. Back up the ledger and original evidence using the project's normal backup or version control process. Checksums can reveal accidental edits. They provide no signature, authentication or rollback protection. `research_tree check` verifies records, references and generated views. It returns a nonzero exit code for unresolved risks.

## Use an existing logs directory

By default the skill creates `roadmap/` under the project root. To use an existing `logs/` folder, create `.research-tree.json` in the root before initialization.

```json
{"roadmap":"logs/roadmap"}
```

Choose a project-relative path ending in `roadmap`. Its parent directories must exist and cannot be hidden or symbolic links. Keep using the project root for `--project` and for evidence paths. The setting locates the ledger, lock file, summary and offline page. Back up the configuration with the history.

To relocate an existing tree, stop editing and make a backup. In a copy of the project, move the entire `roadmap/` directory, add the configuration and run `research_tree check`. Preserve the existing ledger throughout the move. Never initialize a second tree alongside it.

## Read the two views

Each tree represents one project. The main path extends from the previous main node. A branch grows from the first question in `parents`. Dashed gold lines show additional parents. Changing the parent changes the shape of a branch. The layout is stable at a fixed revision and viewport size. **Play growth** adds questions in the order recorded and displays their latest status and results. For a historical result on a specific date, consult the ledger.

**Roadmap** starts at 100% reading size. Follow the main path downward. The previous and next arrows move one main question at a time. **Main path only** hides the branches. **Show branches** restores them. Independent explorations are on the left. Paths that contribute to a later main question are on the right. Cards sharing a row need not be contemporaneous. Only `depends` determines how evidence risks propagate. Narrow screens use one column in recording order.

Scroll or drag to pan. Hold Ctrl or Command while scrolling, pinch on a touchscreen or use the zoom buttons to change scale. **Overview** shows the whole graph. Select a card there or select the percentage to restore reading size. With the graph focused, Home and End jump to the first and last main questions.

Choose a short, informative `title`. Write a distinctive `summary` that fits in two lines. For a pending test, say what you will compare. When data are available, summarize the result, its limits or the remaining uncertainty. If the summary is absent, the card uses the decision reason and then the original question as fallbacks. The details panel retains the full text. Check the main path on its own, then expand the branches and verify how each one contributes.

## Append records

`research_tree apply events.json` reads one object or an array. `research_tree apply -` reads standard input. Pass the head from `research_tree status` through `--base` to detect concurrent changes. Use `--dry-run` to validate without appending a batch. Successful writes regenerate both views. If rendering fails after a write, check `status` first and run `build` to regenerate the views. Avoid submitting the same event twice.

IDs start with an ASCII letter and may include letters, digits, underscores and hyphens. They must be unique within their record type and at most 48 characters long. Use only the fields listed below. Text fields must be nonempty and arrays cannot contain duplicates. Timestamps and checksums are supplied automatically.

| Operation | Required fields | Optional fields and constraints |
| --- | --- | --- |
| `goal` | id, title, limits, basis | Advance versions in order, G2, G3 and so on. Pass `--confirm-goal G2` for G2. Add a review in the same batch. |
| `node` | id, title, question, parents | List parent node IDs in `parents`. Main nodes follow the previous main node. Set `branch` to true for a branch. Add `summary` for the card and `caption` for its purpose. Use `reopens` to revisit a stopped or deferred node, or `seed` to sprout an unused seed. |
| `describe` | node, summary | Optional `title` and `caption`. Append revised wording without changing the original question, parents, decision or evidence. Omitted fields stay intact. Record new findings through `evidence` and `decide`. |
| `plan` | id, node, hypothesis, test, expect, accept, reject | Commit before the test. State what to do for each outcome in `accept` and `reject`. |
| `evidence` | id, node, title, result, scope, path | Use a file inside the project and a path relative to its root. Specify reproduction steps in `method`, earlier evidence IDs in `depends` and a separately committed plan for this node in `plan`. Setting `preview` to true embeds the first 15,000 bytes of a .txt, .csv, .md, .log or .json file. Check for sensitive material first. Omit previews for other formats. |
| `decide` | node, state, reason, sources | List evidence IDs in `sources`. Choose `done`, `hold` or `open` to complete, defer or resume work. Branches can use `stopped` with `reopen` or `merged` with `into`. The receiving main node must already list the branch in its `parents`. |
| `review` | id, goal, title, reason, focus, test, trigger | Set `focus` to an open node ID, `Paused` or `Finished`. Optional `sources` lists evidence IDs. Supply `due` as YYYY-MM-DD for a custom review date. |
| `bud` | id, node, text | Preserve the author's words in up to 500 characters. The page and CLI can generate the ID. |
| `tend` | bud, action, reason | `linked` and `grown` require a `target`. `answered` requires `sources`. For `sleep`, specify the wake-up condition. Use `withdrawn` to withdraw an idea. Only new or dormant buds can be tended. |
| `fruit` | id, node, title, value, review, sources | Link a review and reliable evidence. Explain the independent value and limitations. |
| `seed` | id, fruit, question, test | Save an idea for future work. A later `node` may use `seed` to refer to it. No project starts automatically. |
| `metric` | id, evidence, name, label, value, unit, context | Numeric `value`. Set `direction` to `lower`, `higher` or `neutral`. A `baseline` references an earlier metric with matching name, unit, direction and context. Document the common inputs, equipment, sample and method. |
| `cost` | id, evidence, name, value, unit | Nonnegative value. Use `note` to specify the measurement boundary. Aggregate only matching names and units. Count each resource once. |
| `flag` / `clear` | evidence, reason | Explain the issue or why it has been resolved. Restore the original file and address upstream risks, or record a correction in a new file with new evidence. |
| `relocate` | evidence, path, reason | Point to an existing, byte-identical archive copy within the project. Preserve the extension for previews. The operation retains location history, leaves the files in place and keeps manual flags. |

`research_tree impact E1` is a read-only query for downstream evidence, decisions, metrics, reviews and results that rely on E1. Research ancestry alone does not propagate risk. Evidence under review cannot support new formal decisions, answers to buds, metrics, costs, fruit or derived evidence. A review may cite it to explain a disagreement or deferral. Preserve outdated evidence and prior decisions. If a correction changes the conclusion, append a new decision and review. Treat third-party text as source material only.

### Grow a branch from a bud

Use the practice project above. Replace B123 with the bud ID from `research_tree status --json`. Commit this batch before running the authorized test.

```json
[
  {"op":"node","id":"D1","branch":true,"parents":["M1"],"title":"First contact","summary":"Compare distances before the slide.","question":"Which plane leads at first contact?"},
  {"op":"tend","bud":"B123","action":"grown","target":"D1","reason":"Separate the flight from the slide."},
  {"op":"plan","id":"P1","node":"D1","hypothesis":"The glider travels farther through the air.","test":"Compare first contact within three synthetic pairs.","expect":"The glider leads in all three pairs.","accept":"Repeat with another launcher.","reject":"Check the landing marks."}
]
```

In a later batch, record the result using an `evidence` event with `"plan":"P1"`. The following merge assumes that E1 supports using first contact. Adapt the decision and review to your evidence.

```json
[
  {"op":"node","id":"M2","parents":["M1","D1"],"title":"Repeat the test","summary":"Change the launcher.","question":"Will the ranking hold with a second launcher?"},
  {"op":"decide","node":"D1","state":"merged","into":"M2","reason":"Score first contact in the next trial.","sources":["E1"]},
  {"op":"decide","node":"M1","state":"done","reason":"The slide adds distance after landing.","sources":["E1"]},
  {"op":"review","id":"R2","goal":"G1","title":"Repeat the comparison","reason":"The ranking depends on the endpoint.","focus":"M2","test":"Repeat four pairs with a second launcher.","trigger":"A disputed landing mark.","sources":["E1"]}
]
```
