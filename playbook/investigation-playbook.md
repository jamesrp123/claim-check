# Investigation playbook

The browser extension covers capture, claim checking, the money trail and draft letters. Some cases need more: following a comment-for-a-code DM funnel, researching each brand, and preparing several reports. This playbook covers that.

It is written as a Claude skill ([health-claim-investigation/SKILL.md](health-claim-investigation/SKILL.md)), but it reads fine as a manual checklist too.

## Use it with your own Claude account
1. Download the `health-claim-investigation` folder and zip it (the zip must contain the folder, with `SKILL.md` inside).
2. In claude.ai: **Plugins** in the sidebar (claude.ai/plugins) → **Add** → **Upload plugin** → choose the zip. Older layouts: Customize → Skills → + → Upload a skill. Code execution must be on. For Claude Code, copy the folder into `~/.claude/skills/` instead.
3. Start a chat: "Investigate this post: <link>" and attach the Claim Check evidence packet if you have one.

It runs on your account and your usage. It never sends anything: you review every draft and send it yourself. Read the [creator guide](../docs/creator-guide.md) first.

## Use it by hand
Follow the five steps in the skill file in order: capture and claims, money trail, brand research, drafts, review gate. The hard rules at the top apply either way.
