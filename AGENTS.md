# Repository instructions

## Gemini code audits

When a Gemini code audit is called for, review code only. Use Gemini 4 Neon High (`gemini-4-neon-high`) first. Use Gemini 4 Hydrogen High (`gemini-4-hydrogen-high`) only when Neon is explicitly unavailable (for example, a model-specific access, capacity, or quota error). If neither can run, record the audit as incomplete; don't substitute another model or provider. Record the model actually used.

Never use Gemini 3.8 Flash High (`gemini-3.8-flash-high`) for a code audit, including manual invocations or fallback.

Use the installed read-only Antigravity review runner on the review host: `codex-review review --repo . --base <baseline-commit> --task-id <task-id> --requirements-file <requirements-file> --reviewer antigravity --fallback-reviewer none --model-profile gemini`. The runner selects Neon before Hydrogen; `--fallback-reviewer none` disables fallback to a different reviewer, not the Hydrogen model. This policy does not add a required review or CI gate.

## Copilot code audits

When a Copilot code audit is explicitly called for, start with Copilot Fusion Standard. If the selected model is explicitly unavailable, try MAI Code 2 Max, then Claude Sonnet 5.5, then Grok 4.7. Stop after a successful audit; if no approved model can run, record the audit as incomplete. Record the model actually used. A Copilot audit is code-only, does not replace a Gemini audit, and is not added to Gemini-only workflows.

Fusion routes models internally. If the audit runner cannot verify that Fusion excludes Gemini 3.8 Flash, treat Fusion as unavailable and proceed to MAI Code 2 Max without sending code to Fusion. Reject any audit that reports an unauthorized model.

Use the installed read-only Copilot review runner on the review host: `codex-review review --repo . --base <baseline-commit> --task-id <task-id> --requirements-file <requirements-file> --reviewer copilot --fallback-reviewer none`. The runner enforces the listed model order; `--fallback-reviewer none` prevents switching providers.
