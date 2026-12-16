# Dependabot policy

Dependabot replaced the former Renovate setup (`renovate.json`, app Mend). It runs natively on
GitHub and reads `pnpm-lock.yaml` through the `npm` ecosystem. **Do not re-add `renovate.json`
alongside `.github/dependabot.yml`**: you would get duplicate pull requests.

## Update rules

- **Minor/patch** updates are grouped by family in `.github/dependabot.yml` (`radix-ui`, `i18next`,
  `lint-types-tooling`, `playwright`, and a catch-all `minor-and-patch` group) and are auto-merged
  once the required `Quality (lint · typecheck · build)` check passes — see
  `.github/workflows/dependabot-auto-merge.yml`.
- **Major** updates always land as their own pull request and are reviewed by hand.
- **Framework/runtime dependencies** (`next`, `react`, `react-dom`, `@prisma/client`, `prisma`,
  `sharp`) never enter the auto-merged group: they stay individual pull requests even for a patch,
  because they change the runtime image. The list lives in two places that must stay in sync —
  `exclude-patterns` of the `minor-and-patch` group in `.github/dependabot.yml` and the `frameworks`
  list in `.github/workflows/dependabot-auto-merge.yml`. **Add any new framework/runtime dependency
  to both.**
- Watched ecosystems: `npm` (repository root: `package.json` + `pnpm-lock.yaml`), `github-actions`,
  and `docker` (the root `Dockerfile` base image).

## Schedule and limits

Weekly, Monday 04:00 Europe/Paris, with `open-pull-requests-limit: 8` for npm. Commit prefixes are
`chore(deps)` (or `chore(dev-deps)` for development dependencies) and `ci(deps)` for GitHub Actions,
so they match the Conventional Commit types the version bump hook reacts to.

Dependabot alerts and security updates are enabled on the repository: security pull requests are
opened automatically, outside the grouping above.

Dependabot has no dependency dashboard. To refresh a pull request, comment `@dependabot rebase` (or
`recreate`); use "Check for updates" in the Dependabot tab for a manual pass.

## Auto-merge prerequisites

Repository settings, not code:

- "Allow auto-merge" enabled;
- `Quality (lint · typecheck · build)` required on `main` (see
  [`workflows/README.md`](./workflows/README.md#required-status-check));
- a repository Actions policy allowing `pull_request_target` on
  `.github/workflows/dependabot-auto-merge.yml` for the `dependabot[bot]` actor (and the
  maintainer, so regular pull requests trigger the workflow and skip cleanly). Since
  2026-12-02 GitHub blocks `pull_request_target` by default in public repositories that have no
  explicit event policy, so without it every run fails at startup (`startup_failure`, zero jobs).
  The policy is repository configuration, not stored in the repository.

`dependabot-auto-merge.yml` uses `pull_request_target` because a `pull_request`-triggered run gets a
read-only `GITHUB_TOKEN` from Dependabot and cannot enable auto-merge. The job never checks out or
runs code from the pull request.

## Known exceptions

### `anomalyco/opencode/github` stays on v1.19.5

The OpenCode GitHub Action was removed upstream in v2 (`anomalyco/opencode#59032`): the
`github/action.yml` path no longer exists in the v2 releases, so a v2 bump makes the workflow fail
with "action not found". The `github-v1.x.y` tags stay pinned and functional, and
`.github/workflows/opencode.yml` references v1.19.5 by commit. Dependabot therefore ignores
`anomalyco/opencode*` in the `github-actions` ecosystem. Remove the ignore only when the workflow
migrates to a supported replacement.

### Overrides stay in `package.json` (`pnpm.overrides`)

The project pins `packageManager: pnpm@10.34.9` (also used by CI through `pnpm/action-setup` and by
the Dockerfile). pnpm 10 still reads `pnpm.overrides` and `pnpm.onlyBuiltDependencies` from
`package.json`, so the overrides stay there and the repository has no `pnpm-workspace.yaml`. It is
pnpm 11 that stops reading the field (`The "pnpm" field … no longer read`, keys ignored); the
settings then move to `pnpm-workspace.yaml`, which requires a `packages:` field. Move the overrides
together with that pnpm major upgrade (packageManager, Dockerfile and `onlyBuiltDependencies` for the
native modules), not before.

### `minimatch` 10 consumers run on 11 (dev-only)

`eslint`, `@eslint/config-array` and `@typescript-eslint/typescript-estree` request `minimatch@^10`
and import the named `minimatch` export, which 11 keeps. The `minimatch@10` override is
`>=11.0.10 <12`, the patched range of both the globparts DoS advisory (Dependabot alert #12) and
the shared-matcher-cache advisory (alert #14); `pnpm lint` passes with it.

Those three packages now also request `minimatch@^11` directly, which the version-pinned
`minimatch@10` override does not cover: the `minimatch@11` override (`>=11.0.10 <12`) keeps every
11.x consumer above the alert #14 fix. Bump both floors together when a new minimatch advisory
lands.

### `cross-spawn` 7 floor

`eslint` and `foreground-child` (via `@prisma/dev` ← `prisma`) request `cross-spawn@^7.0.6`. The
`cross-spawn@7` override is `>=7.1.1 <8`, the patched range of the three December 2026 Windows
argument/command-injection advisories (CVE-2026-137197, -137198 and -137199, the last one
critical). Only two of the three had a Dependabot alert when the floor was added, so **do not lower
it to 7.1.0**. Both chains are dev-only (`pnpm audit --prod` is clean), but the production image
copies the whole `node_modules` for the Prisma CLI, so the package still shows up in the Trivy image
scan.

### `minimatch` 3.1.5 (dev-only, alert dismissed)

`eslint-config-next` still pulls `eslint-plugin-import`, `eslint-plugin-jsx-a11y` and
`eslint-plugin-react`, which all pin `minimatch@^3.1.2` at their latest release (2.32.0, 6.10.2 and
7.37.5). `minimatch@3` is therefore capped at `>=3.1.4 <4` in `pnpm.overrides`, below the `11.0.1`
patched version of the DoS advisory (globparts amplification).

**Do not widen that override.** minimatch 10+ dropped the callable default export
(`require('minimatch')` returns `{ minimatch, filter, … }`, `__esModule: true`, no `default`), while
the plugins do `_interopRequireDefault(require('minimatch'))` and call `.default(...)`. `pnpm lint`
still passes with the bump because no enabled rule reaches those code paths, but any rule that uses
glob matching (`jsx-a11y/label-has-associated-control`, `jsx-a11y/control-has-associated-label`,
`import/order` path groups) crashes with `_minimatch.default is not a function`.

The alert is dismissed as tolerable risk: the dependency is dev-only (never in the runtime image) and
the patterns come from this repository's ESLint config, not from user input. Dismissing it also stops
the weekly failed `npm_and_yarn` update jobs. Revisit when the three plugins move to minimatch 10+.
