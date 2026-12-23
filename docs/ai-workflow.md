# Working with the AI agents

How to use the files in this kit with GitHub Copilot in VS Code. Agent files are plain Markdown, so most of this carries over to other tools.

## What is where

| File | Purpose |
|---|---|
| `AGENTS.md` | Commands, boundaries, pointers. Read by agents that support the AGENTS.md standard. |
| `.github/copilot-instructions.md` | Short pointer file for Copilot. |
| `.github/instructions/*.instructions.md` | Rules that apply automatically to matching paths (`applyTo`). |
| `.github/agents/*.agent.md` | Role agents you pick from the agent dropdown in Copilot Chat. |
| `docs/*.md` | Guidelines the agents are told to read. |

## Which agent for which job

| Situation | Agent |
|---|---|
| New feature, unclear scope | `planner`, then use its hand-off buttons |
| New endpoint or API module | `backend` |
| New screen, component, or form | `frontend` |
| New collection, index, or migration | `database` |
| Login, sessions, cookies, uploads, presigned URLs | `auth-storage` |
| Before merging anything that touches auth, files, or data | `security-reviewer` |
| Missing or failing tests | `test-engineer` |

A good loop for each feature: `planner` -> implementer -> `test-engineer` -> `security-reviewer` -> you read the diff.

## Habits that keep this working

1. **Treat these files as security-critical config.** They steer every future generation. Review any change to them like code, and be suspicious of a change that loosens a rule. OWASP's Secure Coding with AI sheet says the same about rules files.
2. **Keep `AGENTS.md` short and hand-written.** Do not let an agent rewrite it. Put detail in `docs/` and point to it. Vague lines like "write clean code" add noise and no behavior.
3. **Keep commands real.** Agents run the commands they find. When a script changes, update `AGENTS.md` in the same commit.
4. **Review the whole diff.** Check lockfiles, CI, config, and test changes, not just the summary. Look for deleted tests, weakened assertions, and new mocks.
5. **Verify dependencies.** AI tools can suggest packages that do not exist. Check the registry page, maintainers, age, and downloads, and run `pnpm audit`.
6. **Keep secrets out of reach.** Exclude `.env*` and key files from the tool's context using the tool's own ignore settings. `.gitignore` does not stop AI tools from reading files.
7. **A human owns every change.** AI review comments do not replace your own review.
8. **Rules are guidance, not enforcement.** Enforce with CI: lint, typecheck, tests, secret scanning, dependency scanning, and code scanning.

## Notes and limits

- Tool names in the agent files (`read`, `edit`, `search`, `execute`, `web`) follow current GitHub and VS Code conventions. If VS Code does not recognize one, adjust it with the tools picker in the agent editor.
- `handoffs` work in VS Code. GitHub's cloud agent ignores them.
- Path-specific `.instructions.md` files are the reliable way to scope rules in Copilot. Nested `AGENTS.md` files are tool-dependent, so this kit does not rely on them.
- Update these files as the project grows. Remove rules that no longer apply.
