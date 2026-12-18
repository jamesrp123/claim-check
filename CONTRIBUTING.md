# Contributing

## Evidence library entries (`src/lib/claims-kb.js`)

The library decides what Claim Check flags, so every entry is held to a clinical standard.

Each entry needs:
1. **Patterns** that match the claim as people actually write it, plus a test in `tests/logic.test.mjs` showing a true match and a near-miss that must not match.
2. **A verdict**: False, Misleading or Unproven. Use the mildest verdict the evidence supports.
3. **A one-paragraph summary** a non-clinician can read, without sarcasm or judgment of the person making the claim.
4. **Primary sources**: current guidelines, regulators (FDA, FTC, CDC, USPSTF), systematic reviews or pivotal trials, with DOIs or stable URLs and the year. No news articles or blogs as the only source.
5. **A second reviewer**: another clinician or scientist with relevant expertise approves the pull request. Note their field in the PR.

Bump `KB_VERSION` in the same PR. The version is printed on every evidence packet so letters can be traced to the library they used.

## Code

- No build step, no dependencies, no remote code. Plain ES modules.
- No feature may send email, post, comment, file a report, or browse a social network with the user's login. Claim Check drafts; people decide and send.
- No feature may help find, contact or identify individual customers, followers or family members of anyone.
- Run `npm test` before opening a PR.

## Tone guard (`src/lib/letters.js`)

Changes that loosen the tone guard need a clear reason in the PR. Changes that tighten it are welcome.
