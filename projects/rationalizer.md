# Rationalizer ablation study: which parts of an AI rationale assistant matter?

A research prototype and within-participant ablation study testing which design components of an LLM rationale assistant affect whether people explain their questionnaire ratings. Adapted from Shih et al. (2026). In a small course study with 15 adults, participants gave a rationale in 73 of 75 trials, no ablation differed reliably from the full design, and helpfulness ratings differed only borderline (N = 11, p = .049). Stack: Python, FastAPI, SQLite, a local Llama 3.2 3B model through Ollama, and statsmodels for analysis.

<!-- TODO-IMAGE: Participant view with three suggested rationales, the final explanation box and the experience ratings -->

## What it is

Coursework for ACIT4080 Intelligent User Interfaces at OsloMet. It is inspired by Rationalizer (Shih et al., 2026), an LLM system that suggests rationales for Likert-scale ratings. It is an adaptation for an ablation study, not the original authors' software, prompts or experimental environment.

What is built:

- A browser app with five short fictional web tasks, each followed by a rating, a 15-second reflection interval and three suggested rationales to select, reject or edit.
- Server-controlled assignment of five conditions with a Williams-style order allocation.
- A researcher dashboard behind local admin login, with registration and CSV/JSON export.
- Analysis, model-benchmark and power-simulation tooling.

## My role

I did this course project alone, with declared AI assistance (ChatGPT and Claude), between October and November 2026: study design, application, tests, analysis and the report. Skills used: Python, FastAPI, SQLite, JavaScript, Ollama, pytest, pandas, statsmodels and GitHub Actions.

## Why I built it

The original Rationalizer evaluation tested the complete system only. My main research question: how do Rationalizer's context, self-input prioritization, guided reflection cue and behavior-grounding components affect users' participation and experience when giving rationales for ratings?

## How it works

Pipeline: fictional task (actions logged) -> rating -> 15-second reflection interval -> condition-specific prompt -> local LLM returns three rationales -> select, reject or edit -> response and events saved to SQLite -> CSV export -> analysis.

Each participant gets five tasks, one per condition:

| Condition | Component varied |
|---|---|
| A0 | Full design, including guided reflection |
| A1 | Reduced added task context |
| A2 | No explicit instruction to prioritize the participant's own explanation |
| A3 | Neutral wait without the guided reflection cue |
| A4 | Behavior summary left out of the prompt |

All conditions keep the same 15-second interval, so A3 changes the cue, not the time available.

<!-- TODO-IMAGE: The 15-second interval with the guided reflection cue (A0) next to the neutral wait (A3) -->

**Generation.** The backend builds the prompt and calls a local model through Ollama (default `llama3.2:3b`). A mock provider lets the app run without a model.

**Outcome definition.** Participation means non-empty final text or at least one selected suggestion. Analysis splits it into four patterns (text only, suggestions only, both, neither), and final text is not treated as proof of unaided writing.

**Model benchmark.** Ten fixed synthetic cases per condition compare `llama3.2:3b` and `llama3.1:8b`. It records JSON validity, schema compliance, latency and distinctness, plus a blinded review sheet.

**Analysis and power simulation.** A report script runs logistic GEE clustered by participant, exact McNemar sensitivity comparisons with bootstrap intervals, Friedman and Wilcoxon tests for the 1 to 7 ratings, and Holm correction. A labelled demo mode tests the pipeline on fabricated data, and a power-simulation script explores sample sizes under illustrative assumptions.

**Privacy and ethics gating.** The app is meant to stay bound to localhost, and development uses synthetic data only. The documentation required approval and review of participant materials, analysis plan and model configuration before human data collection. In the study, participants signed consent, were identified only by pseudonymous codes, and the model ran locally.

**Testing and CI.** GitHub Actions runs pytest and a JavaScript syntax check on pushes and pull requests touching the project.

<!-- TODO-IMAGE: Response-pattern chart by condition from the course report -->

## What I learned

- **Pass is not ready.** The smoke test checks integration and output shape, not rationale quality or research readiness; quality has its own manual check.
- **A benchmark should not pick the model.** It reports diagnostics for human review; exact-string distinctness is a surface-form check, not semantic diversity.
- **Still open:** 15 participants is a small sample, the five tasks are not equivalent, the experience items may be unvalidated, and the scheduler is not a hardened randomization system. The helpfulness difference was borderline (N = 11, p = .049), and no pairwise contrast survived correction.

## Links

- Code: [github.com/PetterRamstad/Rationalizer](https://github.com/PetterRamstad/Rationalizer) (participant data removed)
- Original paper: Shih et al. (2026), Rationalizer, IUI 2026: [doi.org/10.1145/3742413.3789171](https://doi.org/10.1145/3742413.3789171)
- More projects and contact: [github.com/PetterRamstad](https://github.com/PetterRamstad)
