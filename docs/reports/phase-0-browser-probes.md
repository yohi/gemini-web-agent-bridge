# Phase 0 Task 02 — Browser DOM Probe Evidence

## Result and boundary

**Offline result: synthetic probes implemented and exercised. Task 02 overall: NOT COMPLETE.**

This report distinguishes (1) the Human Owner's exploratory observations shared
on 2026-12-06, (2) synthetic fixture test results from this worktree, and (3)
fresh live-browser evidence. No live Gemini page was opened or inspected during
this task because current organization/service permission and an isolated
Chrome profile were not independently confirmed.

`actualBridgeClickAllowed=false` throughout. These probes are passive/read-only:
they do not click, type, submit, publish a result, execute tools, or access
Gemini APIs or network endpoints. Fixtures and test data are synthetic.

## Implemented probe contracts

The four contracts are implemented in their authorized spec files:

- `probeConversationEvidence()` in `tests/browser/probes/conversation.spec.ts`
  records structural counts, message order, and whether all observed messages
  are contained by the sole observed `infinite-scroller`. It rejects ambiguous
  structure. It always leaves conversation identity and turn causality
  `UNPROVEN`; a DOM tail is not promoted to a current or attributable turn.
- `probeAssistantTransition()` in `tests/browser/probes/completion.spec.ts`
  records pending-response, Stop-candidate, `aria-busy`, assistant-count delta,
  and code-block signals. It can report `ACTIVE` or `FINALIZING` as observations,
  but `normalCompletion` and terminal reason remain unproven. Stop disappearance,
  busy disappearance, or code-block appearance alone never proves success.
- `probeComposerSendControl()` in `tests/browser/probes/composer.spec.ts`
  uses only the strict selector
  `rich-textarea [role="textbox"][contenteditable="true"]`, requires exactly
  one match and the observed two contenteditable elements, and blocks absence,
  multiplicity, or count drift. It reports distinct composer and aggregate
  statuses; an ambiguous Send candidate blocks the aggregate and a missing Send
  candidate leaves it `UNPROVEN`. Send/Stop candidates are observed without
  action.
- `probeDocumentTargeting()` and `probeManualSendCausality()` in
  `tests/browser/probes/send.spec.ts` keep browser sender metadata distinct from
  DOM evidence. Missing browser `documentId` remains `UNPROVEN`; no DOM value
  is used to create one. Manual-send correlation is an offline evidence
  synthetic predicate assessment requiring input values to describe one trusted
  click on the unique Send candidate before exactly one visible user turn. Its
  output is explicitly `SYNTHETIC_FIXTURE`; a matching predicate remains
  `UNPROVEN` and does not capture a live event or authorize bridge sending.

`tests/fixtures/dom-observation-schema.json` defines synthetic-only,
non-authoritative observation fields and refusal/unproven cases. It explicitly
keeps successful completion false and bridge clicks disallowed.

## Synthetic verification cases

The offline tests cover:

- Three alternating user/assistant pairs within one scroller, while retaining
  `UNPROVEN` identity and causality.
- Missing/multiple containers, ambiguous order, message outside the scroller,
  and a trailing user turn with stale/absent assistant attribution.
- Composer absent, duplicate strict composers, unexpected contenteditable drift,
  unique strict composer, and duplicate Send candidates.
- Assistant generation in progress, Stop candidate gone while busy remains,
  code block appearing mid-generation, multiple assistant additions, and no
  assistant transition.
- Missing language marker and explanatory prose mixed with a tool-call-shaped
  block; neither is accepted as a protocol call.
- Missing browser `documentId`, browser-supplied metadata, and invalid manual
  click-to-visible-turn counts.

These are **synthetic fixture outcomes only**, not observations of Gemini Web.

## Human Owner observations (not independently reproduced)

The following are retained as supplied evidence, not as fresh measurements:

- The observed conversation used `chat-window`, `infinite-scroller`,
  `user-query`, and `model-response`; three user and three assistant elements
  alternated in DOM order. The latest user/assistant pair shared an ancestor and
  scroller but not a response container.
- Two contenteditable elements were observed; the strict composer selector had
  one match inside `rich-textarea`.
- Stop-candidate disappearance preceded observed `aria-busy` disappearance by
  1193 ms. A code block appeared before it became visible.
- The observed response had one code block; no protocol marker was found in
  inspected attributes or header. This does not prove the marker is absent
  everywhere. That response included explanatory prose and is a rejection case
  under the existing protocol.
- The manual scenarios were exploratory and do not prove autonomous execution,
  automatic publication, or formal Phase 0 performance.

## Live evidence and remaining proof obligations

| Obligation | Current status | What remains |
| --- | --- | --- |
| Conversation identity across tabs, same-title chats, reload/route changes, and unsaved chats | `UNPROVEN` | In an approved isolated profile, observe stable route evidence plus independent visible corroboration; test same and distinct conversations without storing raw identifiers. |
| Current assistant ownership / predecessor causality | `UNPROVEN` | Observe attributable user-input → assistant transition, including old responses, interruption, stop, refusal, regeneration, and navigation. DOM order alone is insufficient. |
| Completion versus stop, failure, refusal, and regeneration | `UNPROVEN` | Observe distinct live lifecycle evidence and its ordering. No single signal may be treated as normal completion. |
| Protocol marker behavior | `UNPROVEN` | Inspect only approved synthetic responses and documented DOM structure. Do not change parser/protocol contract in Task 02. |
| Browser document targeting | `UNPROVEN` unless trusted browser sender metadata is available | Capture actual browser-provided document metadata separately from DOM. Never infer it from page markup. |
| Manual Send → visible user turn causality | `UNPROVEN` live | In an approved profile, observe a trusted human action and the corresponding single visible user turn. This does not prove automated click acceptance. |
| Unique composer / submit affordance on current Gemini UI | `UNPROVEN` live | Recheck strict selector and unique submit candidate across relevant UI states; DOM drift must block. |

No formal evaluation was run. No new Task 02 live observation was performed.
The required Human Owner policy/profile attestation is still outstanding.

## Test method

The repository's existing Vitest configuration includes only
`tests/unit/**/*.test.ts`. It was not modified. New `.spec.ts` probes were run
with the existing Vitest binary and a temporary `/tmp` invocation config that
included only `tests/browser/probes/**/*.spec.ts`; no test-runner dependency or
tracked configuration was added.
