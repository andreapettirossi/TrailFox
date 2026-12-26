const DAYS = 14;
let allResults = [];
let expandedDay = 0; // Preserve the currently open day through live refreshes.
let refreshTimer = null;
let latestHistoryRequest = 0;

// Firefox image data only: frequent sites, saved local cache and open tabs.
const FALLBACK_FAVICON = "icons/favicon-default.svg";
const CACHE_KEY = "trailfoxFaviconCacheV1";
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon)(?:;charset=[a-zA-Z0-9-]+)?;base64,[A-Za-z0-9+/=]+$/;
let faviconsByDomain = new Map();

let currentItem = null;
const menu = document.getElementById("context-menu");

function daysAgo(timestamp) {
  const now = new Date();
  const visit = new Date(timestamp);

  // Compare local calendar dates, not elapsed 24-hour periods. A day can
  // last 23 or 25 hours when daylight saving time changes.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const visitDay = Date.UTC(visit.getFullYear(), visit.getMonth(), visit.getDate());
  return Math.round((today - visitDay) / (1000 * 60 * 60 * 24));
}

function formatDayLabel(day) {
  if (day === 0) return "Today";
  if (day === 1) return "Yesterday";
  if (day === 2) return "2 days ago";
  return `${day} days ago`;
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// When Firefox records both a HTTP visit and its HTTPS counterpart,
// show only the secure version. Match the FULL URL (host, path, query,
// fragment), except for the scheme: unrelated pages must remain visible.
// This only filters the sidebar; nothing is deleted from Firefox history.
function hideHttpWhenHttpsExists(items) {
  const httpsUrls = new Set();
  for (const item of items) {
    try {
      const url = new URL(item.url);
      if (url.protocol === "https:") httpsUrls.add(url.href);
    } catch {
      // Preserve entries with invalid or non-web URLs unchanged.
    }
  }
  return items.filter(item => {
    try {
      const url = new URL(item.url);
      if (url.protocol !== "http:") return true;
      url.protocol = "https:";
      return !httpsUrls.has(url.href);
    } catch {
      return true;
    }
  });
}

async function loadLocalFavicons() {
  const icons = new Map();

  // Top sites give us favicon image data already available in Firefox.
  try {
    const sites = await browser.topSites.get({
      limit: 100,
      onePerDomain: true,
      includeFavicon: true
    });
    for (const site of sites) {
      if (site.url && typeof site.favicon === "string" && IMAGE_DATA_URL.test(site.favicon)) {
        icons.set(getDomain(site.url), site.favicon);
      }
    }
  } catch (error) {
    console.warn("TrailFox: frequent-site favicons unavailable", error);
  }

  // Favicon images captured before tabs closed survive sidebar restarts.
  try {
    const stored = await browser.storage.local.get(CACHE_KEY);
    const savedIcons = stored[CACHE_KEY] || {};
    for (const [domain, favicon] of Object.entries(savedIcons)) {
      if (typeof favicon === "string" && IMAGE_DATA_URL.test(favicon)) {
        icons.set(domain, favicon);
      }
    }
  } catch (error) {
    console.warn("TrailFox: saved favicons unavailable", error);
  }

  // Open tabs take priority over both previous sources.
  try {
    const tabs = await browser.tabs.query({});
    for (const tab of tabs) {
      if (!tab.incognito && tab.url &&
          typeof tab.favIconUrl === "string" && IMAGE_DATA_URL.test(tab.favIconUrl)) {
        icons.set(getDomain(tab.url), tab.favIconUrl);
      }
    }
  } catch (error) {
    console.warn("TrailFox: open-tab favicons unavailable", error);
  }

  faviconsByDomain = icons;
}

// Debounce page visits and title updates so a multi-redirect navigation
// does not cause a series of rapid, distracting rerenders.
function scheduleHistoryRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    loadHistory();
  }, 250);
}

async function loadHistory() {
  const request = ++latestHistoryRequest;
  // Include today and the previous 13 complete local calendar days.
  // Subtracting fixed 24-hour blocks would truncate the oldest day,
  // especially across changes between standard and daylight saving time.
  const now = new Date();
  const startTime = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1)).getTime();

  try {
    const results = await browser.history.search({
      text: "",
      startTime,
      maxResults: 10000
    });
    // Never let an older query overwrite the results of a newer one.
    if (request !== latestHistoryRequest) return;
    // history.search already returns one HistoryItem per URL, last visit first.
    // Do not turn multiple visits to the same URL into duplicate rows.
    const recentResults = results.filter(item => {
      const day = daysAgo(item.lastVisitTime);
      return day >= 0 && day < DAYS;
    });
    // Hide an HTTP redirect twin only if the corresponding HTTPS page
    // is in the same 14-day result set. Keep other HTTP pages untouched.
    allResults = hideHttpWhenHttpsExists(recentResults);
    renderFilteredResults(true);
  } catch (error) {
    console.warn("TrailFox: could not refresh history", error);
  }
}

function renderFilteredResults(preserveView) {
  const q = document.getElementById("search").value.trim().toLowerCase();
  const filtered = q ? allResults.filter(item => {
    const title = (item.title || "").toLowerCase();
    const url = (item.url || "").toLowerCase();
    return title.includes(q) || url.includes(q);
  }) : allResults;
  render(filtered, preserveView);
}

function getScrollAnchor(container) {
  if (window.scrollY < 120) return null;
  const topbar = document.querySelector(".topbar");
  const visibleTop = topbar ? topbar.getBoundingClientRect().bottom : 0;
  for (const element of container.querySelectorAll(".day-header, .item")) {
    const rect = element.getBoundingClientRect();
    if (rect.bottom > visibleTop && rect.top < window.innerHeight) {
      return {
        url: element.dataset.url || null,
        day: element.dataset.day || null,
        top: rect.top,
        scrollY: window.scrollY
      };
    }
  }
  return { scrollY: window.scrollY };
}

function restoreScrollAnchor(container, anchor) {
  if (!anchor) return;
  const selector = anchor.url ? ".item" : ".day-header";
  const element = anchor.url
    ? [...container.querySelectorAll(selector)].find(row => row.dataset.url === anchor.url)
    : [...container.querySelectorAll(selector)].find(header => header.dataset.day === anchor.day);
  if (element && Number.isFinite(anchor.top)) {
    window.scrollBy(0, element.getBoundingClientRect().top - anchor.top);
  } else {
    window.scrollTo(0, anchor.scrollY);
  }
}

function render(results, preserveView = false) {
  const container = document.getElementById("history");
  const anchor = preserveView ? getScrollAnchor(container) : null;
  container.replaceChildren();

  if (!results.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No history items found.";
    container.appendChild(empty);
    restoreScrollAnchor(container, anchor);
    return;
  }

  const grouped = {};

  results.forEach(item => {
    const day = daysAgo(item.lastVisitTime);
    if (!grouped[day]) grouped[day] = [];
    grouped[day].push(item);
  });

  Object.keys(grouped)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach(day => {
      const group = document.createElement("section");
      group.className = "day-group";

      if (day === expandedDay) {
        group.classList.add("open");
      }

      const header = document.createElement("div");
      header.className = "day-header";
      header.textContent = formatDayLabel(day);
      header.dataset.day = String(day);

      const itemsWrap = document.createElement("div");
      itemsWrap.className = "day-items";

      header.addEventListener("click", () => {
        expandedDay = day;
        document.querySelectorAll(".day-group").forEach(g => {
          g.classList.remove("open");
        });
        group.classList.add("open");
      });

      grouped[day]
        .sort((a, b) => b.lastVisitTime - a.lastVisitTime)
        .forEach(item => {
          const row = document.createElement("div");
          row.className = "item";
          row.dataset.url = item.url;
          const title = item.title?.trim() || "(Untitled page)";
          const domain = getDomain(item.url);
          row.dataset.domain = domain;
          const favicon = faviconsByDomain.get(domain) || FALLBACK_FAVICON;

          // Build DOM nodes instead of parsing dynamic HTML. Titles and URLs
          // originate in browser history and must be treated as plain text.
          const itemTop = document.createElement("div");
          itemTop.className = "item-top";

          const faviconImage = document.createElement("img");
          faviconImage.className = "favicon";
          faviconImage.src = favicon;
          faviconImage.alt = "";

          const itemTime = document.createElement("div");
          itemTime.className = "item-time";
          itemTime.textContent = formatTime(item.lastVisitTime);

          const itemTitle = document.createElement("div");
          itemTitle.className = "item-title";
          itemTitle.textContent = title;

          const itemUrl = document.createElement("div");
          itemUrl.className = "item-url";
          itemUrl.textContent = domain;

          itemTop.append(faviconImage, itemTime, itemTitle);
          row.append(itemTop, itemUrl);

          row.addEventListener("click", (e) => {
            if (menu.style.display === "block") {
              e.stopPropagation();
              menu.style.display = "none";
              currentItem = null;
              return;
            }
            browser.tabs.create({ url: item.url });
          });

          row.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            currentItem = item;

            menu.style.top = `${e.clientY}px`;
            menu.style.left = `${e.clientX}px`;
            menu.style.display = "block";
          });

          itemsWrap.appendChild(row);
        });

      group.appendChild(header);
      group.appendChild(itemsWrap);
      container.appendChild(group);
    });

  restoreScrollAnchor(container, anchor);
}

// The favicon cache may receive new images while the sidebar stays open.
// Update only existing image elements, not the whole layout or scroll position.
function refreshVisibleFavicons() {
  document.querySelectorAll(".item").forEach(row => {
    const image = row.querySelector(".favicon");
    const favicon = faviconsByDomain.get(row.dataset.domain) || FALLBACK_FAVICON;
    if (image && image.getAttribute("src") !== favicon) {
      image.src = favicon;
    }
  });
}

document.getElementById("search").addEventListener("input", () => {
  renderFilteredResults(false);
});

// Events are registered as soon as the sidebar opens, before the first fetch.
// A visit may precede the page title; onTitleChanged completes that update.
browser.history.onVisited.addListener(scheduleHistoryRefresh);
browser.history.onTitleChanged.addListener(scheduleHistoryRefresh);
browser.history.onVisitRemoved.addListener(scheduleHistoryRefresh);

// When a newly visited tab yields a local favicon, the background cache writes
// it to storage.local. Refresh the images without touching the result list.
browser.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !Object.prototype.hasOwnProperty.call(changes, CACHE_KEY)) return;
  loadLocalFavicons().then(refreshVisibleFavicons).catch(error => {
    console.warn("TrailFox: could not update saved favicons", error);
  });
});

loadLocalFavicons().then(loadHistory);

document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) {
    menu.style.display = "none";
    currentItem = null;
  }
});

menu.addEventListener("click", async (e) => {
  const action = e.target.dataset.action;
  if (!currentItem || !action) return;

  switch (action) {
    case "new-tab":
      browser.tabs.create({ url: currentItem.url });
      break;

    case "new-window":
      browser.windows.create({ url: currentItem.url });
      break;

    case "copy-url":
      await navigator.clipboard.writeText(currentItem.url);
      break;

    case "copy-title":
      await navigator.clipboard.writeText(currentItem.title || "");
      break;

    case "delete":
      await browser.history.deleteUrl({ url: currentItem.url });
      loadHistory();
      break;
  }

  menu.style.display = "none";
  currentItem = null;
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    menu.style.display = "none";
    currentItem = null;
  }
});