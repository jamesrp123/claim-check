# Claim Check

A free, open-source browser extension for clinicians, scientists and creators who answer health misinformation. Flag a health claim you're looking at, check it against cited evidence, see who is paying for the post, and produce an evidence packet plus factual letters and regulator reports **that you review and send yourself**.

- No AI service, no account, no server. Everything runs in your browser and your cases stay on your computer.
- Works in Chrome, Edge, Brave and Firefox on Mac, Windows and Linux. Safari via one conversion step on a Mac.
- Version 0.7.0. MIT licensed.

## Start here (no coding needed)

Open the Codex app (with a paid ChatGPT plan) or the Claude app's Code tab (with a paid Claude plan), start a new chat, and paste:

```
Set me up with Claim Check. Read https://raw.githubusercontent.com/jamesrp123/claim-check/main/START.md and follow it.
```

It downloads Claim Check, walks you through turning it on in Chrome, then asks which account and post to check. Everything it writes is a draft for you to read. Watch the 2-minute video and copy the sentence at **https://jamesrp123.github.io/claim-check/**

> **Read [the creator guide](docs/creator-guide.md) before you send anything.** Claim Check drafts factual letters; it never sends them. Every letter is your speech, whether you sign it or send it anonymously (the default).

## What it does

1. **Flag.** Open a post, optionally select the caption, then click the toolbar button or right-click → *Flag selected health claim*. Claim Check reads that one tab, once: the visible text around the post, its links and a screenshot. It never scrolls, opens feeds, or runs in the background.
2. **Claim check.** The captured text is matched against a curated evidence library (`src/lib/claims-kb.js`). Each match shows a **suggested** verdict (False / Misleading / Unproven), a summary and its primary sources. You confirm or reject every match, and you can add claims the library missed with your own source.
3. **Money trail.** Discount codes, affiliate networks (LTK, ShopMy, Amazon, Impact, CJ, Rakuten, Awin, Refersion…), link-in-bio hubs, unwrapped Instagram/YouTube/TikTok redirect links, comment-for-a-code DM funnels, tagged accounts, and a brand guess.
4. **FTC disclosure check.** Flags posts with a code or affiliate link but no disclosure, or only an ambiguous tag such as `#sp` or `#collab`.
5. **Evidence packet.** One self-contained HTML file: screenshot, verbatim text, SHA-256 hash of the capture, your confirmed assessments with sources, the commercial relationship, and an optional Wayback Machine archive link.
6. **Drafts.** Letter to the brand, note to the creator, and report text for the FTC, FDA, the platform, affiliate programs (Amazon Associates, ShopMy, LTK, Impact…), your state attorney general, Truth in Advertising (TINA.org), the ad industry's National Advertising Division (as a draft to pass to a company or organization that can file), and, only when the creator displays a professional credential, the licensing board. Drafts:
   - only include claims you confirmed;
   - stay locked until you tick "I have read this draft…" (any edit un-ticks it);
   - pass a **tone guard** that blocks threats, ultimatums and personal attacks, and warns on legal conclusions;
   - are never sent by the extension. You copy them or open them in your own email app, and you press send;
   - are **anonymous by default**: no name, credentials, workplace or email unless you choose to sign in Settings or on a single letter. You don't need any medical background; an optional "About you" field ("a parent", "a nurse") is all an anonymous draft says about you. Each report tab says whether that place accepts anonymous reports (FTC: yes; most state attorney general forms: no; licensing boards: varies by state).

### Screen recording

For reels, stories, live video, or anything in an app: record a browser tab or import a screen recording (for example from a phone), mark claims at timestamps including on-screen text, and **transcribe on your own computer** with Whisper (Transformers.js + ONNX Runtime WebAssembly, bundled in `vendor/`). The speech model downloads once from Hugging Face and is cached; audio is never uploaded.

### Find sponsors in a recording

**Analyze recording** reads the text on screen in every changed frame (captions, overlays, the "Paid partnership" label, @tags, links such as `shopmy.us/name`, discount codes, "Comment LINKS" prompts, credentials) and combines it with the transcript ("use my code jane", "link in my bio"). Every finding has a timestamp so you can check it against the video, because OCR can misread. **Create case and research sponsors** turns it all into a case.

OCR runs on your computer with Tesseract.js (WebAssembly). The engine and English model are bundled in `vendor/tesseract/`: nothing is downloaded and no frame leaves the machine.

### Sponsor ledger and creator lookup

Two ways to see who sponsors a creator, both within Instagram's terms:

| Mode | Effort | What it sees |
|---|---|---|
| **On screen** | you browse | On their profile, right-click → *Start / stop sponsor ledger on this tab*. As you open posts yourself it records Paid partnership labels, codes, affiliate links and tags, and ranks likely sponsors. |
| **Official Instagram API** | one-time setup, then automatic | Bio, website and ~50 recent captions of Business/Creator accounts via the Business Discovery API. It can't see the "Paid partnership" label. Setup below. |

There is deliberately no mode that automatically browses Instagram with your login.

### Automatic sponsor research (optional)

Turn it on once in Settings. It asks for one browser permission (read public websites) and then, for each case:

1. reads the creator's link-in-bio page and follows outbound links;
2. reads each brand's home, contact, about, affiliate, terms and privacy pages and extracts the legal company name, partnership/legal contact emails (with the page each came from), the affiliate platform, and health claims on the brand's own site;
3. checks openFDA recalls and the NIH Dietary Supplement Label Database;
4. adds search links for FDA warning letters, FTC, OpenCorporates and BBB.

It reads public pages only. It never logs in, posts, or emails anyone. Always confirm a contact address on the brand's own site before you write to it.

### Official Instagram API setup (one time, about 15 minutes)

1. In the Instagram app: Settings → *Account type and tools* → switch to a **professional** (Creator or Business) account. It's free and can be switched back.
2. Link that Instagram account to a **Facebook Page** you manage.
3. At developers.facebook.com: *My Apps* → *Create app* → Business type. Add the **Instagram** product and choose *API setup with Facebook login*. Leave the app in Development mode.
4. In the **Graph API Explorer**, pick your app, *Get User Access Token*, and tick `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`.
5. In the **Access Token Debugger**, click *Extend Access Token* (about 60 days).
6. Claim Check → Settings → paste the token → **Connect**.

Your token is stored only in your browser and sent only to graph.facebook.com.

## Install

- **Chrome / Brave / Arc:** Chrome Web Store (link coming).
- **Edge:** Microsoft Edge Add-ons (link coming).
- **Firefox:** addons.mozilla.org (link coming).
- **From source (any browser):** `bash scripts/package.sh`, then
  - Chrome/Edge/Brave: `chrome://extensions` → Developer mode → *Load unpacked* → `dist/extension`;
  - Firefox: `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* → `dist/extension/manifest.json`.
- **Safari (Mac, needs Xcode):** `xcrun safari-web-extension-converter dist/extension --app-name "Claim Check" --macos-only`, then sign and run from Xcode.

## Privacy

Short version: Claim Check has no server and collects nothing. Full policy: [PRIVACY.md](PRIVACY.md).

## Doing more than the extension does

The [investigation playbook](playbook/investigation-playbook.md) (also a ready-made Claude skill) walks through the hands-on part (tracing a comment-for-a-code funnel, writing factual brand letters, filing FTC/FDA/TINA.org reports). You can follow it by hand or load it into your own AI assistant. It runs on your own account.

## Contributing

The evidence library is the heart of the tool. See [CONTRIBUTING.md](CONTRIBUTING.md): every entry needs primary sources and a second clinician's review.

## Tests

```
npm test                        # node:test, no dependencies
python3 -m http.server 8765     # then open http://localhost:8765/tests/harness.html
```

## Not legal or medical advice

Claim Check organizes public information and evidence. It doesn't decide whether anyone broke a law. Verdicts are suggestions until a qualified person confirms them.
