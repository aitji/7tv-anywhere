<div align="center">
<img src=".github/img/marquee.png" alt="7TV Anywhere, Bring your favorite 7TV emotes across the web">

<p><a href="https://addons.mozilla.org/en-US/firefox/addon/7tv-anywhere/" title="Firefox Add-ons"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/img/badge-firefox-dark.svg"><source media="(prefers-color-scheme: light)" srcset=".github/img/badge-firefox.svg"><img src=".github/img/badge-firefox.svg" alt="Firefox users" width="72" height="20"></picture><img src="https://img.shields.io/amo/users/7tv-anywhere?style=flat-square&label=&color=704CC2" alt="Firefox user count" height="20"></a><a href="https://chromewebstore.google.com/detail/7tv-anywhere/cgkabhdkbomilgoofppnnanckhadjmkj" title="Chrome Web Store"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/img/badge-chrome-dark.svg"><source media="(prefers-color-scheme: light)" srcset=".github/img/badge-chrome.svg"><img src=".github/img/badge-chrome.svg" alt="Chrome users" width="76" height="20"></picture><img src="https://img.shields.io/chrome-web-store/users/cgkabhdkbomilgoofppnnanckhadjmkj?style=flat-square&label=&color=704CC2" alt="Chrome user count" height="20"><img src=".github/img/badge-end.svg" alt width="6" height="20"></a>

# **7**TV Anywhere

[Releases](https://github.com/aitji/7tv-anywhere/releases/latest) | [Firefox Add-ons](https://addons.mozilla.org/en-US/addon/7tv-anywhere) | [Chrome Web Store](https://chromewebstore.google.com/detail/7tv-anywhere/cgkabhdkbomilgoofppnnanckhadjmkj) | [PRIVACY](https://github.com/aitji/7tv-anywhere/blob/main/PRIVACY.md)

</div>

**Take your favorite [7TV](https://7tv.app) emotes beyond Twitch!**

Bring the emotes you love to chats, comments, and conversations across the web. 7TV Anywhere recognizes 7TV and configured Twitch channel emote names in supported webpages, displays their familiar images alongside the text, and helps you find emotes with quick autocomplete and an in-page picker.

> 7TV Anywhere is an independent, unofficial extension and **is not** affiliated with or endorsed by 7TV or Twitch.

# 7TV Anywhere
- [7TV Anywhere](#7tv-anywhere-1)
  - [What you can do](#what-you-can-do)
  - [Website compatibility](#website-compatibility)
  - [Installation](#installation)
    - [Packaged build](#packaged-build)
    - [Build from source](#build-from-source)
  - [Privacy](#privacy)
  - [Inspiration](#inspiration)

## What you can do

* [x] Render 7TV and configured Twitch channel emotes in supported webpage text
* [x] Type `:emote` to search in compatible chats, comments, and text fields
* [x] Open a searchable in-page picker with favorites, frequently used emotes, and channel categories
* [x] Choose a compact sidebar or horizontal-tab picker layout
* [x] Add emotes from Twitch channels or individual 7TV emote sets
* [x] Include each configured channel's Twitch follower, subscriber, and Bits emotes
* [x] Follow a channel's current main emote set automatically
* [x] Browse configured channels, sets, and loaded emotes
* [x] Preview disabled emote sets before enabling them
* [x] Disable an emote globally or only for a specific channel
* [x] Match emote names with or without case sensitivity
* [x] Enable or disable individual websites without recording sites you merely visit
* [x] Keep access off by default, grant individual websites, or optionally enable all websites
* [x] Choose a global performance mode or override it per website
* [x] Adjust emote size and set priority
* [x] Stack 7TV zero-width emotes over a base emote
* [x] Customize emote hover cards, native titles, and hover delay
* [x] Import and export your settings
* [x] Toggle the extension with a keyboard shortcut
* [x] See loading and saving activity through the popup and extension badge

First-run onboarding demonstrates the difference website access makes, then asks for an explicit all-websites or per-site choice. Progress resumes after the popup closes, and permission requests can move to a normal browser tab so the browser prompt stays visible. Onboarding can be run again from Settings. The in-page picker button can be dragged, remembers only positions the user explicitly sets for each website, and virtualizes large emote grids. The popup is designed for both desktop browsers and Firefox for Android. Hidden tabs pause emote processing and release their lookup data until they become visible again, reducing background resource use.

<img src=".github/img/screenshots.png" alt="7tv-anywhere's extension showcase on youtube live chat">

> **alt-message:** 7tv-anywhere's extension showcase on youtube live chat

## Website compatibility

Websites build their text and editors in many different ways. Most ordinary webpage text works naturally, while some *rich-text editors* and *highly interactive pages* need special handling.

Access to all websites is optional. You can grant it during onboarding or later in Settings; otherwise, 7TV Anywhere stays off by default and asks only for the individual website you enable.

**7**TV Anywhere uses the maintainer-authored [`sites.jsonc`](./sites.jsonc) rules to avoid known conflicts and provide site-specific notes. Unsupported websites can still be enabled manually when you want to try them.

Compatibility can *vary* as websites update their layouts. If something breaks, please [open an issue](../../issues) and include the website, the affected page or editor, and what you expected to happen.

<img src=".github/img/screenshots2.png" alt="7tv-anywhere's extension showcase on google search 'neurosama'">

> **alt-message:** 7tv-anywhere's extension showcase on google search 'neurosama'

## Installation

- Install 7TV Anywhere from [Firefox Add-ons](https://addons.mozilla.org/en-US/addon/7tv-anywhere)
- Install [Chrome Web Store](https://chromewebstore.google.com/detail/7tv-anywhere/cgkabhdkbomilgoofppnnanckhadjmkj)

Packaged builds are also available from [GitHub Releases](../../releases) for manual installation, development, and testing.

### Packaged build

1. Download the zip for your browser from the latest release:
   - `7tv-anywhere-<version>-chrome.zip`
   - `7tv-anywhere-<version>-firefox.zip`
2. Extract the zip.
3. For Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the extracted folder.
4. For Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `manifest.json` from the extracted folder.

Firefox temporary add-ons are removed when Firefox closes. A signed store version will install normally once the listing is public.

### Build from source

Requires [Node.js](https://nodejs.org/) 20 or newer.

```sh
npm ci
npm run check
```

The build creates:

- unpacked Chrome and Firefox extensions in `build/`
- ready-to-upload browser packages in `dist/`

Run `npm run build` when you only need to rebuild the packages.

<img src=".github/img/screenshots3.png" alt="7tv-anywhere's extension showcase on aitji's github">

> **alt-message:** 7tv-anywhere's extension showcase on aitji's github

## Privacy

Webpage and text-field content is processed locally. **7**TV Anywhere **does not** contain analytics or advertising and **does not** upload raw webpage text or messages.

See the full **[Privacy Policy](./PRIVACY.md)** for local storage, external service, and data-handling details.

## Inspiration

7TV Anywhere was heavily inspired by [SwarmTube](https://github.com/Igrolodz/7tv-SwarmTube), which brought a similar idea to YouTube comments. This project expands the experience to supported sites across the web.

> The default `vedal987` channel is a little nod to where the idea started.

<hr>

Developed by [@aitji](https://aitji.xyz) · Swarm Property · All rights reserved.
