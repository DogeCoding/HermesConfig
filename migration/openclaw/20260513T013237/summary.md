# OpenClaw -> Hermes Migration Report

- Timestamp: 20260513T013237
- Mode: execute
- Source: `/Users/graves/.openclaw`
- Target: `/Users/graves/.hermes`

## Summary

- migrated: 34
- archived: 15
- skipped: 22
- conflict: 0
- error: 0

## What Was Not Fully Brought Over

- `/Users/graves/.openclaw/workspace/AGENTS.md` -> `(n/a)`: No workspace target was provided
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No Hermes-compatible messaging settings found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No allowlisted Hermes-compatible secrets found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No Discord settings found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No Slack settings found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No WhatsApp settings found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No Signal settings found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/.env`: No provider API keys found
- `/Users/graves/.openclaw/openclaw.json` -> `/Users/graves/.hermes/config.yaml`: No TTS configuration found in OpenClaw config
- `/Users/graves/.openclaw/exec-approvals.json` -> `/Users/graves/.hermes/config.yaml`: No allowlist patterns found
- `/Users/graves/.agents/skills` -> `/Users/graves/.hermes/skills/openclaw-imports`: No skills with SKILL.md found in personal cross-project skills
- `(n/a)` -> `/Users/graves/.hermes/tts`: Source directory not found
- `/Users/graves/.openclaw/openclaw.json` -> `(n/a)`: Selected Hermes-compatible values were extracted; raw OpenClaw config was not copied.
- `/Users/graves/.openclaw/memory/main.sqlite` -> `(n/a)`: Contains secrets, binary state, or product-specific runtime data
- `/Users/graves/.openclaw/devices` -> `(n/a)`: Contains secrets, binary state, or product-specific runtime data
- `/Users/graves/.openclaw/identity` -> `(n/a)`: Contains secrets, binary state, or product-specific runtime data
- `(n/a)` -> `(n/a)`: No MCP servers found in OpenClaw config
- `(n/a)` -> `(n/a)`: No hooks configuration found
- `(n/a)` -> `(n/a)`: No approvals configuration found
- `(n/a)` -> `(n/a)`: No memory backend configuration found
- `(n/a)` -> `(n/a)`: No skills registry configuration found
- `(n/a)` -> `(n/a)`: No UI/identity configuration found

## Next Steps

- Review the migration report at /Users/graves/.hermes/migration/openclaw/20260513T013237/summary.md
- Start a new Hermes session (or /reset) to pick up the imported config.
