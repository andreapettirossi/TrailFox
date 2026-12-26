"use strict";

// Only favicon image data supplied by Firefox is kept, never a remote URL.
// This small cache is stored on the user's computer via storage.local.
const CACHE_KEY = "trailfoxFaviconCacheV1";
const MAX_ENTRIES = 250;
const MAX_ICON_LENGTH = 64 * 1024;
const MAX_TOTAL_LENGTH = 4 * 1024 * 1024;
const DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon)(?:;charset=[a-zA-Z0-9-]+)?;base64,[A-Za-z0-9+/=]+$/;

function getDomain(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function validIcon(icon) {
  return typeof icon === "string" && icon.length <= MAX_ICON_LENGTH && DATA_IMAGE_PATTERN.test(icon);
}

let cache = new Map();
let writes = Promise.resolve();

function trimCache() {
  let length = 0;
  for (const icon of cache.values()) length += icon.length;
  while (cache.size > MAX_ENTRIES || length > MAX_TOTAL_LENGTH) {
    const oldestDomain = cache.keys().next().value;
    if (!oldestDomain) break;
    length -= cache.get(oldestDomain).length;
    cache.delete(oldestDomain);
  }
}

function saveCache() {
  // Serialize writes so that simultaneous tab updates cannot overwrite newer data.
  writes = writes.catch(() => {}).then(() => browser.storage.local.set({
    [CACHE_KEY]: Object.fromEntries(cache)
  }));
  return writes;
}

const ready = browser.storage.local.get(CACHE_KEY).then(result => {
  const stored = result[CACHE_KEY];
  if (stored && typeof stored === "object" && !Array.isArray(stored)) {
    for (const [domain, icon] of Object.entries(stored)) {
      if (/^[a-zA-Z0-9.-]+$/.test(domain) && validIcon(icon)) cache.set(domain, icon);
    }
  }
  trimCache();
}).catch(error => {
  console.warn("TrailFox: local favicon storage could not be loaded", error);
});

async function rememberTab(tab) {
  if (!tab || tab.incognito) return;
  const domain = getDomain(tab.url);
  if (!domain || !validIcon(tab.favIconUrl)) return;
  await ready;
  if (cache.get(domain) === tab.favIconUrl) return;
  cache.delete(domain);
  cache.set(domain, tab.favIconUrl);
  trimCache();
  try {
    await saveCache();
  } catch (error) {
    console.warn("TrailFox: favicon could not be saved locally", error);
  }
}

// Registered synchronously, including when Firefox starts an event background page.
browser.tabs.onUpdated.addListener((tabId, changes, tab) => {
  if (changes.favIconUrl || changes.status === "complete") {
    rememberTab(tab);
  }
});

// Populate the cache from tabs already open when this preview loads.
ready.then(async () => {
  try {
    const tabs = await browser.tabs.query({});
    for (const tab of tabs) await rememberTab(tab);
  } catch (error) {
    console.warn("TrailFox: existing tabs could not be inspected", error);
  }
});

// Respect clearing browser history: the favicon cache should not preserve
// a record of deleted browsing domains.
browser.history.onVisitRemoved.addListener(removed => {
  ready.then(async () => {
    if (removed.allHistory) {
      cache.clear();
    } else {
      for (const url of removed.urls || []) {
        const domain = getDomain(url);
        if (domain) cache.delete(domain);
      }
    }
    try {
      await saveCache();
    } catch (error) {
      console.warn("TrailFox: removed-history icon cleanup failed", error);
    }
  });
});
