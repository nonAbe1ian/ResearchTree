# Research Tree · 2

Append in batches. See the [progress summary](README.md).

## 1 · 2026-12-18T09:00:00+00:00 · 1dec83f2fc2c66b463f0165cf78149d90647e3b4ddfb10c69076e5807404d3a2

```json
[
  {
    "op": "init",
    "project": "PaperFlightDemoV2",
    "title": "Paper flight lab",
    "interval": 7,
    "zone": "UTC",
    "example": true
  },
  {
    "op": "goal",
    "id": "G1",
    "title": "Which paper airplane travels farther through the air?",
    "limits": "Fictional example. All distances are synthetic. Three pairs illustrate how a choice of endpoint can reverse a ranking.",
    "basis": "Use the same paper, launch height and room for a dart and a glider."
  },
  {
    "op": "node",
    "id": "M1",
    "title": "What counts as flight?",
    "question": "Should a plane get credit for sliding along the floor?",
    "parents": [],
    "summary": "Separate flight distance from the slide."
  },
  {
    "op": "review",
    "id": "R1",
    "goal": "G1",
    "title": "Choose the first test",
    "reason": "Should a plane get credit for sliding along the floor?",
    "focus": "M1",
    "test": "Compare the first touch and final resting point of each design.",
    "trigger": "Counterevidence, a problem with a source or a need to reconsider the direction"
  },
  {
    "op": "bud",
    "id": "B1",
    "node": "M1",
    "text": "What if the dart just slides farther?"
  },
  {
    "op": "node",
    "id": "M2",
    "parents": [
      "M1"
    ],
    "title": "Pair the flights",
    "question": "Can we compare both designs under the same conditions?",
    "summary": "Use three pairs and alternate launch order."
  },
  {
    "op": "node",
    "id": "D1",
    "parents": [
      "M2"
    ],
    "branch": true,
    "title": "Where it stops",
    "question": "Which plane wins if we include the slide?",
    "summary": "The dart wins by 30 cm on the floor."
  },
  {
    "op": "node",
    "id": "D2",
    "parents": [
      "M2"
    ],
    "branch": true,
    "title": "Where it lands",
    "question": "Which plane wins at the instant it touches the floor?",
    "summary": "The glider leads in all three pairs."
  },
  {
    "op": "tend",
    "bud": "B1",
    "action": "grown",
    "target": "D2",
    "reason": "Score first contact separately to isolate flight distance."
  },
  {
    "op": "plan",
    "id": "P1",
    "node": "D2",
    "hypothesis": "The glider travels farther through the air.",
    "test": "Compare first contact distances within each pair of synthetic flights.",
    "expect": "The glider leads in all three pairs.",
    "accept": "Repeat with a second launcher.",
    "reject": "Check the launch angle and inspect the landing marks."
  }
]
```

## 2 · 2026-12-20T10:00:00+00:00 · 5b6d96c9184614a7e1854304fb64e1ddb5c1299352cf03ccc5d49bb891958c4e

```json
[
  {
    "op": "evidence",
    "path": "flights.csv",
    "preview": true,
    "scope": "Three synthetic pairs, in centimeters.",
    "id": "E1",
    "node": "D1",
    "title": "Distance including the slide",
    "result": "The dart stops at 500 cm on average and the glider at 470 cm.",
    "method": "Average each design's final position in the two stop columns.",
    "sha256": "6710a7c4c0089a4cde8ef149ac5a87ea2c0e139d8288fc5bb9bbb8fdfce73fcd"
  },
  {
    "op": "evidence",
    "path": "flights.csv",
    "preview": true,
    "scope": "Three synthetic pairs, in centimeters.",
    "id": "E2",
    "node": "D2",
    "plan": "P1",
    "title": "Distance at first contact",
    "result": "The glider averages 450 cm and the dart 400 cm. The glider leads by 50 cm.",
    "method": "Average the touch columns. Compare the two entries within each row.",
    "sha256": "6710a7c4c0089a4cde8ef149ac5a87ea2c0e139d8288fc5bb9bbb8fdfce73fcd"
  },
  {
    "op": "metric",
    "evidence": "E2",
    "name": "Mean flight distance",
    "unit": "cm",
    "context": "Three synthetic pairs, measured at first contact",
    "direction": "higher",
    "id": "K1",
    "label": "Dart",
    "value": 400
  },
  {
    "op": "metric",
    "evidence": "E2",
    "name": "Mean flight distance",
    "unit": "cm",
    "context": "Three synthetic pairs, measured at first contact",
    "direction": "higher",
    "id": "K2",
    "label": "Glider",
    "value": 450,
    "baseline": "K1"
  },
  {
    "op": "node",
    "id": "M3",
    "parents": [
      "M2",
      "D2"
    ],
    "title": "Compare the rankings",
    "question": "Does the endpoint change the answer?",
    "summary": "First contact reverses the ranking."
  },
  {
    "op": "node",
    "id": "D3",
    "parents": [
      "M3"
    ],
    "branch": true,
    "title": "Launch order",
    "question": "Could a first throw advantage change the comparison?",
    "summary": "Repeat with equal turns going first."
  },
  {
    "op": "node",
    "id": "M4",
    "parents": [
      "M3"
    ],
    "title": "Can we repeat it?",
    "question": "Would the glider still lead with a different person throwing?",
    "summary": "Keep first contact as the endpoint."
  },
  {
    "op": "decide",
    "node": "M1",
    "state": "done",
    "sources": [
      "E1",
      "E2"
    ],
    "reason": "A slide changes the measured distance after a flight has ended."
  },
  {
    "op": "decide",
    "node": "M2",
    "state": "done",
    "sources": [
      "E2"
    ],
    "reason": "Each row records a paired comparison under the same conditions."
  },
  {
    "op": "decide",
    "node": "D1",
    "state": "stopped",
    "sources": [
      "E1",
      "E2"
    ],
    "reason": "The resting point includes a slide.",
    "reopen": "Revisit it if total travel becomes the goal."
  },
  {
    "op": "decide",
    "node": "D2",
    "state": "merged",
    "into": "M3",
    "sources": [
      "E2"
    ],
    "reason": "Use the first contact mark for the comparison."
  },
  {
    "op": "decide",
    "node": "M3",
    "state": "done",
    "sources": [
      "E1",
      "E2"
    ],
    "reason": "Changing the endpoint reverses the winner in this example."
  },
  {
    "op": "review",
    "id": "R2",
    "goal": "G1",
    "title": "A different winner",
    "sources": [
      "E1",
      "E2"
    ],
    "reason": "The glider leads by 50 cm in flight. The dart leads by 30 cm after sliding. These are fictional data.",
    "focus": "M4",
    "test": "Try four pairs with another person. Let each design go first twice and mark the first point of contact.",
    "trigger": "A disputed landing mark or a change in the launch method."
  },
  {
    "op": "bud",
    "id": "B2",
    "node": "M4",
    "text": "Could we film the landing in slow motion?"
  },
  {
    "op": "fruit",
    "id": "F1",
    "node": "D2",
    "review": "R2",
    "sources": [
      "E1",
      "E2"
    ],
    "title": "A paired landing log",
    "value": "The table records contact and rest separately. Reuse it when sliding or bouncing may affect a score."
  },
  {
    "op": "seed",
    "id": "S1",
    "fruit": "F1",
    "question": "How much does floor texture change the slide?",
    "test": "Compare the distance after first contact on paper and on felt."
  }
]
```
