# Second Brain: a local-first harness that coordinates AI coding agents with review gates

A personal AI work environment where Claude Code and Codex share one local task ledger: every output is hashed, reviewed by a different agent and checked by an independent verifier before a task can close. The personal vault stays local and note edits need explicit approval. Stack: Python standard library, SQLite, Ollama, MCP, pywebview and GitHub Actions.

<!-- TODO-IMAGE: Architecture diagram: dashboard, task ledger, worker/reviewer/verifier agents, local vault and retrieval index -->

## What it is

A version-controlled system for building and testing a personal AI-powered knowledge and work environment. The repository holds the harness, retrieval, skills and tests; the Obsidian vault stays separate and local-only.

What it does:

- Coordinates agents through a shared SQLite task ledger instead of chat history.
- Starts headless Claude Code runs from a desktop dashboard, with an allowlist of tools.
- Searches approved vault folders locally.
- Proposes note changes that are applied only after approval.

## My role

I designed and built it alone, working with Claude Code and Codex as execution clients (November to December 2026). Later backlog rounds ran through the harness itself. Skills used: Python, SQLite, Ollama, MCP, unittest, GitHub Actions and PowerShell.

## Why I built it

The README's vision is a dependable workspace where AI assistants can use personal knowledge, project context and approved tools for research, software development and writing. Its principles include human control over consequential actions and no credentials or sensitive personal information in Git.

## How it works

Pipeline: owner prompt -> ledger task with risk-classed work packages -> model routed per role -> worker claims a package -> artifact registered with SHA-256 -> peer review -> independent verification -> task completed.

<!-- TODO-IMAGE: Dashboard Pipelines view with worker, review, verify and merge steps (synthetic data) -->

**Task ledger.** A local SQLite ledger holds tasks, work packages, dependencies, checkpoints and handovers. Agents claim a package with an expiring lease and a short-lived token (only its hash is stored). Dependent work cannot be claimed until its dependencies are verified, and declared file resources are locked. SQLite triggers keep event history and artifact records append-only.

**Review rule.** For code, security and data packages the reviewer must be at least one model tier above the worker; high-tier work needs a different high-tier model. A rejected artifact version can never be accepted later. The third rejection records an escalation to the next tier, and a package worked on with a fallback model is then paused until the owner resumes it.

**Routing and privacy.** A deterministic router picks each role's model by privacy, capability and cost. The headless launcher refuses `local_only` tasks, which go to local Ollama models. Headless runs never inherit the owner's other MCP servers, have GitHub tokens removed and push disabled, and work in other repositories only in separate Git worktrees. These are guard rails, not a sandbox.

**Retrieval.** A separate index, stored outside the vault, covers an explicit allowlist of vault folders. Keyword search uses SQLite FTS5, semantic search a local Ollama embedding model, and hybrid search fuses both by reciprocal rank. Embedding calls may only go to loopback endpoints, and agents search through a read-only MCP server.

**Approval-gated write-back.** Note changes are created as proposals. Applying one needs a named approver, refuses a target changed since the proposal, and backs up the old version.

**Provider-neutral skills.** Reusable skills (planning, repository features, research synthesis, orchestration) live in one canonical folder with per-client adapters. All are still drafts.

**Dashboard.** An offline desktop app shows tasks, pipelines, model tiers and health checks, and starts or continues runs.

<!-- TODO-IMAGE: Dashboard Tasks view with task cards (synthetic data) -->

**Testing and CI.** GitHub Actions runs the validation pipeline on Ubuntu and Windows with Python 3.12: compilation, a secret scan, skill validation and ten offline unittest suites; CI never starts a real model. A golden suite of four fixed tasks runs by hand with a real model and checks the resulting ledger state.

## What I learned

- **Records are not permissions.** Path scopes, claims and agent identities are metadata or caller assertions, and the docs say so instead of calling them a sandbox.
- **Enforce review independence in code.** The ledger, not the prompt, enforces the tier rule and the ban on re-accepting a rejected hash.
- **Keep personal data out of Git.** Case-level retrieval evaluation files were removed; only synthetic fixtures and aggregate metrics may be committed.
- **Still open:** host-enforced permissions and verified identities, a Codex process adapter, headless work in another repository (built but untried), cross-client testing of the draft skills, and full owner acceptance testing.

## Links

- The code is private because the system works on personal data.
- More projects and contact: [github.com/PetterRamstad](https://github.com/PetterRamstad)
