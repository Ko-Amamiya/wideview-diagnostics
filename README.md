# WideView Diagnostics

WideView is a deterministic pipeline diagnostic dashboard. It is designed for one operational rule:

> Pause, inspect the whole dependency chain, and fix the root cause before downstream symptoms.

The app accepts a documented JSON pipeline run, validates its structure, identifies the earliest independent failure, maps downstream blast radius, evaluates recovery safeguards, and exports a concise incident report.

## What it demonstrates

- Next.js App Router and React client interaction
- Strict TypeScript domain models
- A deterministic root-cause engine with dependency traversal
- Safety gates for checksums, backups, rollback readiness, and unresolved critical events
- Accessible, responsive UI without a component library
- Browser-local JSON input and Markdown export
- Node test runner coverage for root cause, guard decisions, healthy runs, validation, and symptom separation

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verify

```bash
npm test
npm run typecheck
npm run build
```

## Diagnostic model

1. Validate unique stage IDs, dependency references, and event timestamps.
2. Sort error and critical events by time.
3. Select the earliest failure that is not explained by an already failed dependency.
4. Traverse the dependency graph to calculate blast radius.
5. Score health from checks, stage states, and event severity.
6. Block or pause risky actions when recovery safeguards are not verified.
7. Produce ordered repair actions that start at the root.

## Privacy

The demo has no API calls and sends no run data anywhere. Diagnosis is performed in the browser. The repository contains only synthetic sample data.

## License

MIT
