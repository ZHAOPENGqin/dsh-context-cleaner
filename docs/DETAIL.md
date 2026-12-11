# Context cleaner

Clean the model context of a single DSH session.

Open a normal session and click the context button next to the composer. The panel lists the model context by turn: a normal turn has only two choices, **You sent** and **DSH reply**; the DSH reply merges every assistant step and all tool output in that turn, so intermediate steps are not separate checkboxes. Injected context and compaction summaries live in the **Other context** section and remain separately selectable.

Injected rows are labelled by source — memory (AGENTS.md), runtime, skills, time — and a memory row lists the files that were actually loaded. The panel header aggregates the AGENTS.md item count and estimated tokens, and multiple time snapshots fold into one collapsed group that expands into individually selectable rows. The system prompt appears as a summary line only, without its text. Compaction summaries are recognised from the DSH `compact-checkpoint` message source, with the body tag kept only as a fallback.

Select units and remove them from future model requests. The chat transcript keeps the original messages.

A completed turn also offers **Branch a new session from turn N**: the branch icon opens a split preview, turns 1–N go to the new session, turn N+1 and later stay in this one, and this session is left untouched. Removed content travels with the copied prefix, so it stays removed in the new session.

Limits:

- Removal only affects future model requests. Local JSONL logs, exports, and content already sent to the model provider are not erased.
- There is no undo, and the main chat keeps showing removed messages.
- Removing a compaction summary permanently loses the older context it condensed.
- Removal is unavailable while the session is running, has queued input, or is compacting.
- Requires DSH `0.2.2-rc.5`; compatible below `0.3.0`.