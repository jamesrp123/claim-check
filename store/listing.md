# Store listing text (Chrome Web Store, Edge Add-ons, Firefox AMO)

Version 0.6.0. Paste these into each store's form. Links point to the GitHub repo; they work once it is public.

## Shared fields

**Name:** Claim Check: Health Sponsor Accountability

**Summary / short description (125 characters, same as the manifest):**
Check a health claim against cited evidence, trace who sponsors the post, and draft factual letters that you review and send.

**Category:** Chrome: Tools. Edge: Productivity. Firefox: Social & Communication (or Privacy & Security if you prefer; the Mozilla list changes).

**Language:** English (United States)

**Homepage / support URL:** https://github.com/jamesrp123/claim-check

**Privacy policy URL:** https://github.com/jamesrp123/claim-check/blob/main/PRIVACY.md

**Search terms (Edge, up to 7):** health misinformation, fact check, FTC disclosure, influencer, supplements, sponsored posts, evidence

### Detailed description

Claim Check helps clinicians, scientists and science communicators respond to health misinformation in sponsored social-media posts, with evidence and without drama.

Flag a post and Claim Check:
• matches health claims against a curated, clinician-reviewed evidence library with primary sources (guidelines, regulators, systematic reviews), and shows a suggested verdict that you confirm or reject;
• finds the money trail: discount codes, affiliate links, link-in-bio pages, comment-for-a-code DM funnels, tagged brands;
• checks for missing or ambiguous FTC sponsorship disclosure (#sp, #collab);
• builds a self-contained evidence packet with a screenshot, verbatim text and a SHA-256 hash;
• drafts factual letters to the brand and the creator, and report text for the FTC, FDA, the platform, affiliate programs, state attorneys general and Truth in Advertising.

You stay in control:
• Drafts include only claims you confirmed and stay locked until you mark them as reviewed.
• A tone guard blocks threats, ultimatums and personal attacks.
• Claim Check never sends, posts, comments or files anything. You copy the draft and send it yourself.

Also included:
• Screen recording or video import for reels and stories, with speech-to-text and on-screen text recognition that run entirely on your computer and pull codes, tags and links out of the video.
• A sponsor ledger that records Paid partnership labels as you browse a creator's profile yourself.
• Optional automatic sponsor research that reads public brand websites, openFDA recalls and the NIH supplement label database.
• Optional lookups through Instagram's official API with your own access token.

Private by design: no account, no server, no analytics, no AI service. Your cases stay in your browser.

Free and open source (MIT): https://github.com/jamesrp123/claim-check

Claim Check is not legal or medical advice. It organises public information; you decide what it means and what to send.

## Chrome Web Store: Privacy practices tab

**Single purpose:**
Help a user document and respond to health claims in a social-media post they choose to flag: check the claim against cited evidence, identify the commercial sponsor, and prepare an evidence packet and draft letters the user reviews and sends themselves.

**Permission justifications:**
- **activeTab:** When the user clicks the toolbar button or the context-menu item, Claim Check reads the text, links and a screenshot of that one tab to create a case. It reads no other tab and nothing in the background.
- **scripting:** Runs the capture script in the tab the user just flagged (granted by activeTab), and in a page the user started a sponsor ledger on.
- **contextMenus:** Adds "Flag selected health claim" and "Start / stop sponsor ledger on this tab" to the right-click menu.
- **storage:** Saves cases, assessments, drafts and settings locally in the browser.
- **unlimitedStorage:** Cases can include screenshots and screen recordings, which exceed the default local storage quota. Nothing leaves the device.
- **Optional host permission https://\*/\*:** Requested only when the user turns on automatic sponsor research or the Instagram API. Used to read public pages the user's case points to: the creator's link-in-bio page, brand websites linked from it (home, contact, about, terms pages), the public openFDA and NIH Dietary Supplement Label Database APIs, and graph.facebook.com for the user's own API token. The set of brand domains can't be known in advance, so a narrower pattern isn't possible. Requests are sent without cookies.

**Are you using remote code?** No. All JavaScript and WebAssembly ship in the package (vendor/transformers is the unmodified @huggingface/transformers 3.8.1 build; vendor/tesseract is unmodified Tesseract.js 7.0.0 with its core and English model, loaded only from the package). The speech-recognition model weights downloaded from huggingface.co are data, not code.

**Data usage:** Do not tick any data type. Claim Check does not collect or transmit user data to the developer or any third party; everything is stored locally. (If a reviewer asks, explain: the flagged page's content and the optional Instagram token are stored only in local extension storage; the token is sent only to graph.facebook.com on the user's request.)

Then tick all three certifications (no selling, no unrelated use, no creditworthiness use).

## Firefox AMO: notes to reviewer

Claim Check is plain, unbundled ES modules with no build step; the uploaded zip is the source. The only minified files are unmodified third-party files from the npm package @huggingface/transformers 3.8.1 (vendor/transformers/): transformers.min.js (SHA-256 aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa), ort-wasm-simd-threaded.jsep.mjs (08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9) and ort-wasm-simd-threaded.jsep.wasm (c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39). Download: https://registry.npmjs.org/@huggingface/transformers/-/transformers-3.8.1.tgz (dist/ folder). They run local speech-to-text in a worker; the model weights (Xenova/whisper-base.en) are fetched from huggingface.co on first use. vendor/tesseract/ holds unmodified Tesseract.js files for local OCR: tesseract.esm.min.js and worker.min.js from npm tesseract.js 7.0.0 dist/ (SHA-256 64871d76c75609fd5413b88a8171e2ef40deedd77d5875ba23df104b2d05eb29, 576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d), tesseract-core-simd-lstm.wasm.js from npm tesseract.js-core 6.1.2 (9d7c43fb206dc9f48475228b46bf35f888fa9e6259da2e67d5a75c77049f2dc7) and eng.traineddata.gz from npm @tesseract.js-data/eng 1.0.0, 4.0.0_best_int/ (45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91). The library's default jsDelivr URLs are overridden in src/lib/ocr.js (workerPath, corePath, langPath all point inside the package, workerBlobURL false), so nothing is loaded from a CDN. 'wasm-unsafe-eval' in the CSP is needed for ONNX Runtime WebAssembly. data_collection_permissions is "none": nothing is sent to the developer.

To test: open any public web page with health text (for example tests/fixture-post.html served locally), select text, right-click → "Flag selected health claim".

## Edge Add-ons: notes for certification

Same as the Firefox note above, minus the AMO-specific lines. Edge accepts the Chrome package unchanged.
