<p align="center">
  <img src="icons/trailfox-logo.png" alt="TrailFox" width="370">
</p>

<p align="center">
  <strong>The browser history sidebar I couldn't find.</strong><br>
  A simpler, more thoughtful way to revisit where you've been on Firefox.
</p>

---


https://github.com/user-attachments/assets/681bc8ad-cded-4fc4-8176-cf3fb67523b3



## Why TrailFox?

Browser history should help you find a page, not make you work to find it.

TrailFox was born from a personal frustration: after trying several ways to improve Firefox's history, I still couldn't find the clean, straightforward experience I wanted. So I designed my own.

Instead of adding more controls, TrailFox brings your recent browsing history into a carefully organised sidebar: easy to scan, easy to search, and always up to date.

## Features

- **Day by day:** browse the last 14 calendar days, neatly grouped by date.
- **No repeated URLs:** each distinct URL appears once, under the date of its **most recent visit**. This is an intentional design decision.
- **Live history:** new visits and updated page titles appear without reopening the sidebar.
- **Fast search:** filter visited pages by title or URL.
- **Useful actions:** open pages, copy information and remove individual history entries through the context menu.
- **Familiar favicons:** reuse favicon images available through Firefox and keep a limited cache locally, even after tabs are closed.
- **Less clutter:** when the same page has both HTTP and HTTPS history entries, prefer the HTTPS entry.

## Privacy first

TrailFox works inside Firefox. It does not send your browsing history, searches or cached favicon images to external servers. It has no analytics, advertising, tracking or account requirement.

Favicon images are retrieved from Firefox and stored in a limited local cache using `storage.local`. TrailFox does not depend on external favicon services.

The extension requires permissions to read browser history, access favicon data from tabs and frequent sites, save its local favicon cache and copy text when requested. See `manifest.json` for the precise permission list.

## Installation

**Firefox for desktop.** TrailFox **0.1.8** has been submitted to Mozilla Add-ons for public distribution. The official installation link will be added here when publication is confirmed.

### Development/testing

1. Download or clone this repository.
2. Open `about:debugging` in Firefox and choose **This Firefox**.
3. Select **Load Temporary Add-on** and choose `manifest.json` from the repository folder.

Temporary installations are meant for testing and do not replace the signed, official Add-ons release.

## The story behind TrailFox

> Software should adapt to people, not people to software.

I'm **Andrea Pettirossi**, a visual designer with more than 30 years of experience in design and digital communication. I created TrailFox's concept, name, logo, visual identity, user experience, HTML and CSS.

The JavaScript functionality was initially developed with the assistance of **Gemini**, with subsequent technical reviews and improvements supported by **ChatGPT**. AI helped me turn a clearly designed idea into real working software, without giving up creative direction.

TrailFox is free, with no advertising or monetisation. I made it for myself, and I'm sharing it in the hope that someone else will say: *"Finally, this is the history sidebar I've been looking for."*

## Project and support

- **Author and design:** Andrea Pettirossi
- **Support:** [trailfox@andreapettirossi.com](mailto:trailfox@andreapettirossi.com)
- **Website:** [andreapettirossi.com](https://andreapettirossi.com)
- **Platform:** Mozilla Firefox desktop

## Copyright and reuse

**Copyright © 2026 Andrea Pettirossi. All rights reserved.**

This repository is public so the project and its code can be inspected. It is **not currently licensed as open source**. Please do not redistribute or reuse the code or visual assets without permission. The software itself is intended to be available free of charge through Mozilla Add-ons.

An open-source licence may be considered in the future.
