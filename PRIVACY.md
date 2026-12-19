# Claim Check privacy policy

Effective 18 December 2026.

Claim Check is a browser extension with no server, no accounts, no analytics and no advertising. **The developers never receive any of your data.**

## What stays on your computer

Everything you create in Claim Check is stored only in your browser profile's extension storage:
- text, links and a screenshot of a post you choose to flag (read once, from the tab you flag, when you click);
- screen recordings you make or import, their transcripts, on-screen text read from them (OCR) and frames;
- your claim assessments, notes, drafts, sponsor ledgers and research results;
- your settings, including, only if you enter them, the name, credentials, workplace and email used when you choose to sign a draft (drafts are anonymous by default), and, if you add one, an Instagram API access token.

Removing the extension deletes this data. You can export any case as an HTML or JSON file; what you do with an export is up to you.

## When Claim Check connects to the internet

Only in these cases, and only directly from your browser to the site named:

| When | Where | What is sent |
|---|---|---|
| First time you transcribe a recording | huggingface.co | A normal download request for the speech model. No audio or text is sent. |
| Automatic sponsor research, if you turn it on | The creator's public link-in-bio page, brand websites linked from it, api.fda.gov, api.ods.od.nih.gov | Ordinary page or search requests (brand and company names for the FDA and NIH databases). No cookies are sent. |
| Official Instagram API, if you set it up | graph.facebook.com | Your access token and the username you look up. |
| You click a link Claim Check shows (searches, Wayback Machine "save", report forms) | That site | Whatever that link contains, in a normal browser tab you opened. |

Speech-to-text and on-screen text recognition (OCR) both run on your computer. The OCR engine and its English model are bundled with the extension, so OCR uses no network at all.

Those sites' own privacy policies apply to those requests.

## What Claim Check never does

- It does not send, sell or share your data with the developers or anyone else.
- It does not send email or messages, post, comment, or file reports. You do those yourself.
- It does not read pages you don't flag, run in the background on your browsing, or use your social-media login to browse.
- It does not use remote code. All code ships inside the extension.

## Permissions

- `activeTab`, `scripting`: read the one tab you flag, when you click.
- `contextMenus`: the right-click menu items.
- `storage`, `unlimitedStorage`: keep your cases and recordings locally.
- Optional access to websites (`https://*/*`): asked only when you turn on automatic sponsor research or the Instagram API, and used only for the requests listed above. You can revoke it in your browser's extension settings.

## Children

Claim Check is not directed at children under 13 and collects no information from anyone.

## Changes

If this policy changes, the new version will be published here with a new effective date, and any change to what leaves your computer will be announced in the extension's release notes before it takes effect.

## Contact

Open an issue on the project's GitHub repository.
