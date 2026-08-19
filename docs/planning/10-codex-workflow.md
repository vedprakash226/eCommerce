# Codex Workflow

## Delivery loop

1. Recall relevant memory/ADRs and read repository instructions.
2. Inspect the exact source, dependency, runtime, policy, and dirty-tree state.
3. Define a small vertical task with acceptance, security envelope, owned paths, and tests.
4. If parallel work is justified, use read-only agents in a shared checkout or isolated worktrees for writers. Never permit two writers in one worktree.
5. Implement with tenant, credential, billing/settlement, privacy, and file-size invariants intact.
6. Run focused tests, then the repository verification gate.
7. Reconcile changes and create an evidence receipt tied to the exact source snapshot.

## Task shape

Prefer one migration, API slice, connector capability, or UI workflow per review. A task must name failure paths and affected tenant boundaries. Do not auto-commit, push, merge, deploy, publish, or delete worktrees without explicit authorization.

## Permanent guardrails

- Marketplace-specific schemas stay inside connector adapters.
- All seller-owned reads and writes include server-derived tenant scope.
- Credentials and raw authorization/webhook values never enter logs or client props.
- Subscription billing never creates or mutates marketplace settlement records.
- PostgreSQL is the default before adding infrastructure.
- Keep implementation files below 500 lines and validate all public boundaries.
