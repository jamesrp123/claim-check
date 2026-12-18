# Submission checklist

Everything here is done by the account owner. Nothing has been submitted.

Upload file for all three stores: `dist/claim-check-<version>.zip` from `bash scripts/package.sh`. Images are in `store/images/`. Text is in `store/listing.md`.

## 0. Before any store
- [ ] Create the public GitHub repo and push (see the main README). Replace `OWNER` in `manifest.json` (`homepage_url`) and `store/listing.md`.
- [ ] Confirm the privacy policy URL opens without signing in: `https://github.com/OWNER/claim-check/blob/main/PRIVACY.md`.
- [ ] Decide on a publishing email you check often. It can't be changed later on the Chrome Web Store. A dedicated address (not a work or hospital address) is best; it may be shown publicly.
- [ ] Load `dist/extension` unpacked in Chrome and Firefox and run one case end to end.

## 1. Chrome Web Store (one-time registration fee, currently US$5)
Dashboard: https://chrome.google.com/webstore/devconsole
- [ ] Register, pay the fee, verify the contact email.
- [ ] Choose **non-trader** if you are not distributing as a business (affects EU disclosure).
- [ ] *New item* → upload the zip.
- [ ] **Store listing:** description, category, language, 128×128 icon (already in the package), screenshots (`store/images/screenshot-*.png`, 1280×800), small promo tile (`promo-small-440x280.png`), homepage and support URLs.
- [ ] **Privacy practices:** single purpose, one justification per permission, "No" to remote code, no data types ticked, three certifications, privacy policy URL. All text in `store/listing.md`.
- [ ] **Distribution:** Free, Public, all regions.
- [ ] Submit. Broad optional host access (`https://*/*`) usually means a longer, in-depth review; days to a few weeks.

## 2. Microsoft Edge Add-ons (free)
Partner Center: https://partner.microsoft.com/dashboard/microsoftedge/overview
- [ ] Register as an Edge extension developer (free, Microsoft account).
- [ ] *Create new extension* → upload the same zip.
- [ ] Availability: Public, all markets.
- [ ] Properties: category Productivity, privacy policy URL (required, because the extension reads page content), website, support contact.
- [ ] Store listing: description, `logo-300x300.png`, screenshots, small promo tile, search terms.
- [ ] Notes for certification: paste the Edge note from `store/listing.md`.
- [ ] Publish. Review usually takes up to 7 business days.

## 3. Firefox Add-ons (free)
Developer Hub: https://addons.mozilla.org/developers/
- [ ] Sign in with a Firefox account, accept the distribution agreement.
- [ ] *Submit a New Add-on* → **On this site** → upload the zip. The add-on ID is fixed in the manifest; never change it, or updates break.
- [ ] Source code question: answer **No** (no build step); the reviewer note explains the vendored third-party files and gives their npm source and SHA-256.
- [ ] Listing: name, summary, description, category, support site, privacy policy (paste PRIVACY.md text), license MIT, screenshots.
- [ ] Notes to reviewer: paste the Firefox note from `store/listing.md`.
- [ ] Submit. Automated signing is quick; human review may follow later.

## 4. Safari (optional, Apple Developer account)
- [ ] On a Mac with Xcode: `xcrun safari-web-extension-converter dist/extension --app-name "Claim Check" --macos-only`.
- [ ] Set your team in Signing & Capabilities, test, then Archive → App Store Connect (free app). Needs an App Store privacy label ("Data Not Collected") and the privacy policy URL.

## 5. After approval
- [ ] Put the three store links in the README *Install* section.
- [ ] For every update: bump `version` in `manifest.json`, rebuild, upload the new zip to each store. Note any change to what leaves the computer in the release notes and PRIVACY.md before it ships.
