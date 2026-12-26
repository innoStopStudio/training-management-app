<div align="center">

# Training Management App

**Workout planning, training logs and historical progress in one place.**

Academic MVP · Programming professional practice · 2026

Next.js · React · TypeScript · Supabase · PostgreSQL

[Español](docs/README.es.md) · [User guide (ES)](docs/GUIA_DE_USO.md) · [Validation](docs/VALIDATION.md)

</div>

> An anonymized portfolio edition of a professional practice project completed at Instituto TECLAB. The original project and private demonstration environment are kept separate. All example records are fictional.

## The problem

Preparing routines, recording workouts and reviewing trainee progress can involve scattered documents and messages. The project explores how to bring that workflow together without losing historical context or giving every user the same level of access.

## The solution

The application supports three distinct roles:

| Role | What it can do |
| --- | --- |
| Coach | Manage trainees and responsibilities, exercises, templates, personalized drafts, routine publications and history. |
| Collaborator | Consult the routines and history of assigned trainees; read-only. |
| Trainee | View a published routine, record completed sets and loads, close a session and review history. |

## Interface

The interface was designed around the coach's planning workflow and the trainee's mobile experience, using restrained typography and a neutral palette.

Six mobile screenshots from the working private portfolio demonstration. All displayed records are fictional. Select any image to view it at full size.

<table>
  <tr>
    <td align="center" valign="top" width="50%"><strong>Coach dashboard</strong><br><a href="docs/screenshots/01-coach-dashboard.webp"><img src="docs/screenshots/01-coach-dashboard.webp" width="300" alt="Coach dashboard"></a><br><sub>Quick access to trainees, exercises and planning.</sub></td>
    <td align="center" valign="top" width="50%"><strong>Routine planning</strong><br><a href="docs/screenshots/02-coach-planning.webp"><img src="docs/screenshots/02-coach-planning.webp" width="300" alt="Routine planning"></a><br><sub>Reusable template and personalized draft.</sub></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%"><strong>Collaborator dashboard</strong><br><a href="docs/screenshots/03-collaborator.webp"><img src="docs/screenshots/03-collaborator.webp" width="300" alt="Collaborator dashboard"></a><br><sub>Read-only access to assigned trainees.</sub></td>
    <td align="center" valign="top" width="50%"><strong>Published routine</strong><br><a href="docs/screenshots/04-trainee-routine.webp"><img src="docs/screenshots/04-trainee-routine.webp" width="300" alt="Published routine"></a><br><sub>Training days, exercises and prescribed sets.</sub></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%"><strong>Workout editor</strong><br><a href="docs/screenshots/05-trainee-editor.webp"><img src="docs/screenshots/05-trainee-editor.webp" width="300" alt="Workout editor"></a><br><sub>Completed sets, decimal loads and saved state.</sub></td>
    <td align="center" valign="top" width="50%"><strong>Session history</strong><br><a href="docs/screenshots/06-trainee-history.webp"><img src="docs/screenshots/06-trainee-history.webp" width="300" alt="Session history"></a><br><sub>Completed session and recorded results.</sub></td>
  </tr>
</table>

[Additional views: template details and full session history](docs/SCREENSHOTS.md).

## A key design decision

Templates are reusable, drafts can be customized and published routines retain independent historical versions. A training session references the version used when it begins, so later changes do not rewrite previous workouts.

```mermaid
flowchart LR
    T[Template] --> D[Personalized draft]
    D --> P[Published routine version]
    P --> S[Training session]
    S --> H[Historical record]
```

## Technical approach

| Layer | Technology |
| --- | --- |
| Application | Next.js App Router, React, TypeScript |
| Interface | CSS Modules, Antonio and Questrial fonts |
| Identity | Supabase Auth, server-side session checks |
| Data | PostgreSQL, SQL migrations and transactional functions |
| Access control | Row-Level Security (RLS) and server-side authorization |
| Demo hosting | Vercel preview, privately protected |

The workout editor supports decimal loads, kg/lb units, automatic saving, a temporary local draft for unconfirmed changes and explicit session closure. Local draft recovery is not full offline operation.

## Validation

- TypeScript, ESLint and Next.js build passed during maintenance.
- Twenty database migrations applied to a local test database; role isolation and workout workflow tested using synthetic data.
- Thirteen local browser checks passed for the editor, with simulated server actions, across desktop and mobile viewport sizes.
- A private online preview was manually accepted by the author on her Motorola on 24 December 2026.

These checks do not establish complete security, accessibility or production readiness. [Validation details and limitations](docs/VALIDATION.md).

## Run locally

Use an isolated development Supabase project, a Node.js version compatible with Next.js 16 and fictitious data only. Follow the [setup guide in Spanish](docs/README.es.md#5-ejecución-local-para-demostración).

```sh
cd web
npm ci
# Configure .env.local from .env.example before starting.
npm run dev
```

The repository includes source code, database migrations and local test scripts. No public live demo, genuine client data, account credentials or private deployment URLs are provided.

## Scope and learning

This is an academic MVP rather than a commercial product. Payments, messaging, nutrition, complete offline support and production operation remain outside its scope.

The work involved problem analysis, functional requirements, domain modeling, responsive interfaces, development, testing and documentation, with AI assistance in analysis, coding, debugging and review. The project is preserved as a record of the author's learning; subsequent improvements can be versioned separately.

## License

The original project code and documentation are published for portfolio review. No open-source license is granted; all rights in the author’s own material are reserved. Viewing and forking on GitHub remain subject to GitHub’s Terms of Service. Third-party components remain subject to their respective licenses.

**Author:** Leona Dewkass · Professional practice · Instituto TECLAB
