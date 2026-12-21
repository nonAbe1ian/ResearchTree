"""Build a standalone, fictional research tree from three synthetic pairs of flights."""
import argparse
import csv
import sys
import tempfile
from pathlib import Path
from statistics import mean

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / "research-tree/scripts"))
from store import initial_events, publish, transact

OUTPUT = BASE / "dist/research-tree-demo.html"
# Pair, first design thrown, first contact and final position for each design in cm.
FLIGHTS = (
    (1, "dart", 400, 490, 450, 470),
    (2, "glider", 420, 520, 440, 460),
    (3, "dart", 380, 490, 460, 480),
)


def build(root):
    """Write a fresh example with a stable ID so exported drafts can be imported."""
    events = initial_events(
        "Paper flight lab",
        "Which paper airplane travels farther through the air?",
        "Fictional example. All distances are synthetic. Three pairs illustrate how a choice of endpoint can reverse a ranking.",
        "Use the same paper, launch height and room for a dart and a glider.",
        "Should a plane get credit for sliding along the floor?",
        "Compare the first touch and final resting point of each design.",
        zone="UTC",
        example=True,
        project="PaperFlightDemoV2",
    )
    events[2].update(
        title="What counts as flight?", summary="Separate flight distance from the slide."
    )
    events.extend(
        [
            dict(op="bud", id="B1", node="M1", text="What if the dart just slides farther?"),
            dict(
                op="node",
                id="M2",
                parents=["M1"],
                title="Pair the flights",
                question="Can we compare both designs under the same conditions?",
                summary="Use three pairs and alternate launch order.",
            ),
            dict(
                op="node",
                id="D1",
                parents=["M2"],
                branch=True,
                title="Where it stops",
                question="Which plane wins if we include the slide?",
                summary="The dart wins by 30 cm on the floor.",
            ),
            dict(
                op="node",
                id="D2",
                parents=["M2"],
                branch=True,
                title="Where it lands",
                question="Which plane wins at the instant it touches the floor?",
                summary="The glider leads in all three pairs.",
            ),
            dict(
                op="tend",
                bud="B1",
                action="grown",
                target="D2",
                reason="Score first contact separately to isolate flight distance.",
            ),
            dict(
                op="plan",
                id="P1",
                node="D2",
                hypothesis="The glider travels farther through the air.",
                test="Compare first contact distances within each pair of synthetic flights.",
                expect="The glider leads in all three pairs.",
                accept="Repeat with a second launcher.",
                reject="Check the launch angle and inspect the landing marks.",
            ),
        ]
    )
    transact(root, events, create=True, confirm="G1", when="2026-12-18T09:00:00+00:00")
    with (root / "flights.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(
            [
                "pair",
                "first_design",
                "dart_touch_cm",
                "dart_stop_cm",
                "glider_touch_cm",
                "glider_stop_cm",
            ]
        )
        writer.writerows(FLIGHTS)
    dart, dart_stop, glider, glider_stop = (mean(row[i] for row in FLIGHTS) for i in range(2, 6))
    margin = glider - dart
    if margin != 50 or dart_stop - glider_stop != 30 or any(r[4] <= r[2] for r in FLIGHTS):
        raise ValueError("The example text and flight table disagree")
    evidence = dict(
        op="evidence",
        path="flights.csv",
        preview=True,
        scope="Three synthetic pairs, in centimeters.",
    )
    metric = dict(
        op="metric",
        evidence="E2",
        name="Mean flight distance",
        unit="cm",
        context="Three synthetic pairs, measured at first contact",
        direction="higher",
    )
    events = [
        dict(
            evidence,
            id="E1",
            node="D1",
            title="Distance including the slide",
            result=f"The dart stops at {dart_stop} cm on average and the glider at {glider_stop} cm.",
            method="Average each design's final position in the two stop columns.",
        ),
        dict(
            evidence,
            id="E2",
            node="D2",
            plan="P1",
            title="Distance at first contact",
            result=f"The glider averages {glider} cm and the dart {dart} cm. The glider leads by {margin} cm.",
            method="Average the touch columns. Compare the two entries within each row.",
        ),
        dict(metric, id="K1", label="Dart", value=dart),
        dict(metric, id="K2", label="Glider", value=glider, baseline="K1"),
        dict(
            op="node",
            id="M3",
            parents=["M2", "D2"],
            title="Compare the rankings",
            question="Does the endpoint change the answer?",
            summary="First contact reverses the ranking.",
        ),
        dict(
            op="node",
            id="D3",
            parents=["M3"],
            branch=True,
            title="Launch order",
            question="Could a first throw advantage change the comparison?",
            summary="Repeat with equal turns going first.",
        ),
        dict(
            op="node",
            id="M4",
            parents=["M3"],
            title="Can we repeat it?",
            question="Would the glider still lead with a different person throwing?",
            summary="Keep first contact as the endpoint.",
        ),
        dict(
            op="decide",
            node="M1",
            state="done",
            sources=["E1", "E2"],
            reason="A slide changes the measured distance after a flight has ended.",
        ),
        dict(
            op="decide",
            node="M2",
            state="done",
            sources=["E2"],
            reason="Each row records a paired comparison under the same conditions.",
        ),
        dict(
            op="decide",
            node="D1",
            state="stopped",
            sources=["E1", "E2"],
            reason="The resting point includes a slide.",
            reopen="Revisit it if total travel becomes the goal.",
        ),
        dict(
            op="decide",
            node="D2",
            state="merged",
            into="M3",
            sources=["E2"],
            reason="Use the first contact mark for the comparison.",
        ),
        dict(
            op="decide",
            node="M3",
            state="done",
            sources=["E1", "E2"],
            reason="Changing the endpoint reverses the winner in this example.",
        ),
        dict(
            op="review",
            id="R2",
            goal="G1",
            title="A different winner",
            sources=["E1", "E2"],
            reason="The glider leads by 50 cm in flight. The dart leads by 30 cm after sliding. These are fictional data.",
            focus="M4",
            test="Try four pairs with another person. Let each design go first twice and mark the first point of contact.",
            trigger="A disputed landing mark or a change in the launch method.",
        ),
        dict(op="bud", id="B2", node="M4", text="Could we film the landing in slow motion?"),
        dict(
            op="fruit",
            id="F1",
            node="D2",
            review="R2",
            sources=["E1", "E2"],
            title="A paired landing log",
            value="The table records contact and rest separately. Reuse it when sliding or bouncing may affect a score.",
        ),
        dict(
            op="seed",
            id="S1",
            fruit="F1",
            question="How much does floor texture change the slide?",
            test="Compare the distance after first contact on paper and on felt.",
        ),
    ]
    transact(root, events, when="2026-12-20T10:00:00+00:00")
    if publish(root, check=True)["risks"]:
        raise ValueError("The demo has unresolved evidence")
    return root / "roadmap/index.html"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Create an editable example in a new directory")
    args = parser.parse_args()
    if args.out:
        root = args.out.resolve()
        root.mkdir(parents=True, exist_ok=False)
        print(build(root))
        return
    OUTPUT.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent) as directory:
        page = build(Path(directory).resolve())
        page.chmod(0o644)
        page.replace(OUTPUT)
    print(OUTPUT.name)


if __name__ == "__main__":
    main()
