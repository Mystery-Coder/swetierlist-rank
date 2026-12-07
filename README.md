# SWE Tier Rank

Upload a resume PDF and find out where you rank against the **Top 250 companies on
[SWE Tier List](https://swetierlist.com)** — every company scored for fit, best match first.

## What it does

- You drop in a resume PDF (or try the built-in sample resume), optionally noting a dream role/focus.
- It returns a full fit ranking of all 250 companies: your top match, overall strength, best-fit
  engineering archetype, and two screen signals (likely to pass resume screens / elite S-tier signal).
- Your Top 10 can be copied as text or exported as CSV, and either the Top 10 or the full results
  card (summary tiles, archetype probabilities, and Top 10) can be copied as a shareable image
  or downloaded as PNG.
- The full list is searchable and filterable by sector and tier, sortable by your fit or by SWE rank,
  with movement versus the SWE Tier List rank for every company.
- The company data (rank, tier, sector, stage, HQ, valuation, logos) is refreshed weekly from
  swetierlist.com, since its rankings update daily.

## The Gemini Decisions API

Instead of asking a generative model to *write* a ranking, this app uses Google's
[Gemini Decisions API](https://aistudio.google.com/docs/decisions-api) (`POST /v1beta/decisions`,
model `gemini-decision-1`), which is built for machine judgments: you send one shared input plus a set
of typed questions, and it returns calibrated probabilities in a single forward pass — no generated
text, no output tokens.

Three question types are used here, all in **one request**:

- **`score`** — one per company (250 total): *"How strong a fit is this candidate for X?"* answered on a
  0–4 rubric, returned as a probability-weighted expected score. That score becomes the fit %.
- **`choice`** — one over 8 engineering archetypes (quant trading, AI research, ML engineering,
  backend/infra, frontend/product, security, hardware/systems, generalist), returned as a probability
  for every archetype.
- **`noul`** — two yes/no probabilities: would this resume pass screens at competitive firms, and does
  it carry an elite S-tier signal?

Plus one overall-strength `score`, for 254 questions total. The resume PDF is sent natively as a
document input, so there is no OCR or text-extraction step. The rubric is sent once in the shared
input with short per-question labels, keeping a ranking to ~32k input tokens. Ranking itself happens
in ordinary code: sort by expected score, break ties by confidence, then by SWE rank.

> Unofficial project. Company data and logos belong to SWE Tier List and their respective owners.
> Fit scores are calibrated probabilities, not hiring guarantees.
