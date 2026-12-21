# Research Tree · V2

Research Tree is a local Codex skill for following a question across experiments. Record an idea, trace a decision back to its evidence and pick up where the last review left off. Each project has one tree and two views of the same history.

[Open the offline demo](dist/research-tree-demo.html) · [Download the skill](dist/research-tree-v2.zip) · [Read the skill guide](research-tree/SKILL.md) · [See the record formats](research-tree/references/operations.md)

## Try the paper flight lab

Download [research-tree-demo.html](dist/research-tree-demo.html) and open it in a browser. On a repository hosting site, choose **Download raw file**. The page works offline without a login, installation or model access.

**Which paper airplane flies farther?** A dart beats a glider if you measure where the planes come to rest. But the dart slides farther after landing. The [three fictional pairs of flights](examples/paper-flight/flights.csv) tell a different story at first contact.

| Average distance | Dart | Glider | Lead |
| --- | ---: | ---: | --- |
| First contact | 400 cm | 450 cm | Glider by 50 cm |
| Final position | 500 cm | 470 cm | Dart by 30 cm |

All numbers, questions and decisions in this example are synthetic. They illustrate how the endpoint changes the winner. They say nothing about which design flies farther in practice.

![Seven questions grow into the paper flight tree](docs/paper-flight-growth.gif)

1. In **Tree**, select **Play growth**. Pause when the two scoring methods branch from **M2**. The replay shows the order in which questions were recorded, with their latest findings and status.
2. In **Roadmap**, open **D1** and **D2**. Expand the evidence preview to see both measurements for each pair. **D1** stops because sliding adds distance after landing. **D2** merges into **M3**, which adopts first contact.
3. Select **M3** and follow its parents. In the tree, **Trace** highlights the path and dashed gold lines show additional parents. In the roadmap, **Main path only** hides the branches. **Show branches** brings them back.
4. Open **Fruit** to see how the paired landing log led to a **seed** about floor texture. Select **M4** and choose **Add a bud** to save an idea for the next test.

![Paper flight roadmap with both scoring methods and the comparison at M3](docs/paper-flight-roadmap.png)

[Desktop tree](docs/paper-flight-tree.png) · [Phone tree](docs/paper-flight-tree-phone.png) · [Phone roadmap](docs/paper-flight-roadmap-phone.png) · [Progress summary](examples/paper-flight/roadmap/README.md) · [Event history](examples/paper-flight/roadmap/tree.md)

The roadmap opens at 100%. Scroll or drag to pan, use Ctrl or Command with the scroll wheel to zoom, or pinch on a touchscreen. **Overview** fits the whole graph. Select a card to return to reading size. On narrow screens, cards form one column in recording order.

## Edit a local copy

On macOS, double-click [Open Research Tree.command](Open%20Research%20Tree.command). It creates an editable copy in `.build/paper-flight` on first use and reopens that copy on later runs. From a terminal in the checkout, run the first command once, then the second whenever you want to edit.

```sh
python3 -B tools/demo.py --out .build/paper-flight
./tree --project .build/paper-flight serve --open
```

**Connected** means the loopback editor saves buds, fruit and seeds directly to this local copy. Press Ctrl+C in the terminal to stop it. The editor never calls a model or starts an experiment.

**Offline** means drafts stay in the browser. Local file storage can be restricted, so export the records and keep the file until import succeeds. To import from the standalone demo, replace the filename below with your export path.

```sh
./tree --project .build/paper-flight import records.json --dry-run
./tree --project .build/paper-flight import records.json
./tree --project .build/paper-flight check
```

The demo and editable copy share a project ID. Repeating an identical import is safe. A different project ID blocks import.

**Keep research private.** Use a separate project directory for your work. A generated HTML page contains the project history and any enabled evidence previews. Exports, screenshots and progress summaries can also reveal research details. Inspect them before sharing. The public demo is rebuilt from [fixed fictional inputs](tools/demo.py).

## Install the skill

Extract [research-tree-v2.zip](dist/research-tree-v2.zip) so the entry point is `~/.codex/skills/research-tree/SKILL.md`. You can also symlink the [research-tree](research-tree) directory there for development. The skill needs Python 3.9 or later and system time zone data.

Start a Codex session in your own project and ask it to help.

> Use `$research-tree` to organize this investigation. Read the existing material first. Identify the goal, constraints, first test and open uncertainties. If there is an existing roadmap, rehearse the migration in a copy.

For an initialized project, run these commands from its root.

```sh
python3 -B ~/.codex/skills/research-tree/scripts/tree.py status
python3 -B ~/.codex/skills/research-tree/scripts/tree.py serve --open
```

## What the tree records

- **Questions and decisions.** Roots hold the goal and constraints. The trunk follows the main questions. Branches preserve alternatives, including why a path stopped or what a merge contributed.
- **Ideas.** A bud preserves the author's words. Ask Codex to review it against the evidence. During review, mark a reusable result as fruit. A seed records a follow-up question and its first test.
- **Evidence.** Record the plan and observations in separate batches. Compare metrics against compatible baselines and account for resources by unit. Use `parents` for question ancestry and `depends` for evidence dependencies. Only evidence dependencies propagate evidence risks.

The append-only ledger lives in `roadmap/tree.md` by default. Use `check` to detect changed evidence or stale views and `build` to regenerate the summary and HTML. You can [configure a logs directory](research-tree/references/operations.md#use-an-existing-logs-directory). Evidence paths start at the project root. Existing V2 ledgers remain readable, including their original wording. The default review interval is seven days. Reminders appear when you open the project.

## Verify the checkout

```sh
./tree --project examples/paper-flight check
./tree --project examples/paper-flight impact E2
python3 -B -m unittest discover -s tests -v
node tests/growth.cjs
node tests/browser.cjs
```

The browser tests need Node.js, Playwright and Chromium. Set `BROWSER_PATH` if needed. Tests use temporary projects. See [AGENTS.md](AGENTS.md) for the repository layout, rebuild commands and release checks.
