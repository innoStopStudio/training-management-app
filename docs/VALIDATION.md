# Validation and maintenance

## Academic version and portfolio edition

The original project was developed as part of the professional practice in 2026. The anonymized portfolio edition preserves its main features, with maintenance changes to dependencies, access control, interface contrast, layout and editor navigation.

## Evidence (24 December 2026)

| Area | Result and scope |
| --- | --- |
| Application | TypeScript, ESLint and Next.js build passed during the maintenance revision; the private preview was ready. |
| Dependency audit | npm audit reported zero known vulnerabilities at the time of maintenance; this is not a current or exhaustive security guarantee. |
| Database | Twenty migrations applied to an isolated local PostgreSQL test engine (PGlite). Local role visibility and workflow assertions passed, including publication, isolation, save retry and closure. |
| Browser | Thirteen editor checks passed on the actual component with simulated server actions. Viewports: 320, 390, 768 and 1440 px. Checked input validation, unit, simulated save/reload, offline draft, reconnection, closure confirmation, read-only state and mobile overlay regression. |
| Manual acceptance | Author reported a successful interactive online check on her Motorola using the protected preview on 24 December 2026. This is a manual acceptance report, not exhaustive test coverage. |

The demo has a separately provisioned backend using fictional accounts and data. No original application or backend was altered by these tests. Real email delivery, broad browser/device coverage, full accessibility and production security/performance testing remain out of scope.

## Local SQL checks

From the repository root:

```sh
cd tests/sql-smoke
npm ci
node check.mjs
node seed-check.mjs
```

These scripts use an in-memory PostgreSQL-compatible test engine and simulated identity claims; they do not require the private demonstration database. Always use fictional data and an isolated development environment for additional integration testing.

See [technical documentation](README.es.md) for local setup and domain rules.
