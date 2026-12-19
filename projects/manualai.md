# ManualAI: question answering over PDF manuals with visible sources

ManualAI answers questions about uploaded PDF manuals with an inspectable retrieval pipeline: every answer comes with the retrieved passages it used (rank, similarity score, pages), and by default everything runs locally. Stack: Python 3.12, FastAPI, SQLAlchemy and Alembic on SQLite, sentence-transformers for embeddings and a local LLM through Ollama.

<!-- TODO-IMAGE: Question and answer in the ManualAI web UI with cited sources below -->

## What it is

A document-management and retrieval-augmented generation (RAG) system for manuals. The API, SQLite database and Ollama model run locally by default.

What it does:

- Upload a PDF; it is processed in the background with a visible job status (pending, processing, completed, failed).
- Ask a question in the browser UI and get an answer plus a list of cited sources.
- Adjust retrieval from the UI: Top K, Candidate K and a score threshold.
- Run it with uv or Docker Compose; production mode requires an API key.

## My role

An independent learning project I have built on my own since February 2026, with Claude and Codex as coding assistants: backend, retrieval, generation, UI, tests and CI. Skills used: Python, FastAPI, SQLAlchemy, Alembic, SQLite, sentence-transformers, Ollama, pytest, Docker and GitHub Actions.

## Why I built it

The goal I set in the README is to answer questions about uploaded manuals "while keeping the retrieval pipeline inspectable".

Each answer comes with the passages retrieved for it (rank, similarity score, pages and chunk ID), listed below the answer in the browser UI.

## How it works

Pipeline: PDF -> text extraction -> chunking -> embedding -> SQLite storage -> query embedding -> cosine search -> score filter -> prompt with sources -> local LLM -> answer + citations.

<!-- TODO-IMAGE: Pipeline diagram from PDF upload to answer with citations, matching the stages above -->

**Processing.** Uploads and jobs are saved before work starts, and pending jobs are recovered at startup. Text is extracted page by page with pdfplumber. A fixed-size chunker (1000 characters, 100 overlap) keeps track of which pages each chunk covers. Chunks are embedded with a sentence-transformers model (default `intfloat/multilingual-e5-small`) and stored in SQLite through SQLAlchemy, with Alembic migrations. A Tesseract OCR extractor for scanned PDFs has its own tests, but the default pipeline uses pdfplumber.

**Retrieval.** The question is embedded, every stored chunk is scored with exact cosine similarity, and candidates below the threshold are dropped. The retriever has a reranker hook; the default is a no-op, and there is no cross-encoder or hybrid search yet. I kept exhaustive SQLite search as a deterministic baseline for evaluation. Qdrant appeared in earlier configuration but is not implemented, so any backend other than `sqlite` is rejected at startup.

**Generation.** The prompt labels each source with its chunk ID and pages, marks the context as untrusted reference material, and tells the model to say when the evidence is not enough. Ollama runs the model locally (default `llama3.1:8b`).

<!-- TODO-IMAGE: Sources panel close-up: ranked citations with score, pages and chunk ID, plus the retrieval controls -->

**Design.** Each processing subsystem exposes a protocol that consumers depend on, so implementations can be swapped. Each subsystem gets a fake implementation for tests.

**Evaluation.** A runner script reads a hand-reviewed JSONL benchmark (question plus the chunk IDs that contain the answer), queries the API and reports mean Recall@K, MRR, hit rate, latency and errors. It measures the citations the API returns; answer groundedness and refusal on unanswerable questions need a separate evaluation. The runner is built and its parsing is unit-tested, but a real reviewed benchmark does not exist yet, so there are no results to report.

**Testing and CI.** The suite has contract, implementation (unit) and integration tests, written test-first. GitHub Actions runs ruff, pytest with a coverage report, an Alembic upgrade and a Docker image build on pushes to main, develop, feature and overhaul branches, and on pull requests.

## What I learned

- **A setting is not a feature.** Qdrant was configured but had no adapter. I removed it from Compose and made startup reject unsupported backends.
- **Give each piece of data one owner.** An architecture decision record limits each pipeline artifact to what its own stage produces. An embedding holds only its chunk ID, model name and vector, and points back to the chunk for text and pages.
- **Prompts are not guarantees.** Instructions reduce hallucination and prompt-injection risk but do not remove it.
- **Separate claimed from verified.** My overhaul plan tracks what exists in source separately from what has been verified.
- **Still open:** a full upload-to-answer smoke test, a real benchmark, answer-grounding evaluation, browser tests, clickable citations in the UI, and a durable job queue for multi-process use.

## Links

- Code: [github.com/PetterRamstad/ManualAI](https://github.com/PetterRamstad/ManualAI)
- More projects and contact: [github.com/PetterRamstad](https://github.com/PetterRamstad)
