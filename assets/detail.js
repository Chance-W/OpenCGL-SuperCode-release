"use strict";

// Included in both existing script bundles so the same URLs work on the static host.
(() => {
  const links = [...document.querySelectorAll("a[data-locale]")];
  const current = document.documentElement.lang.startsWith("zh") ? "zh" : "en";
  const key = "opencgl.language";
  const valid = value => value === "zh" || value === "en";
  const requested = new URLSearchParams(location.search).get("lang");
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Storage is optional. */ }

  const preferred = (navigator.languages?.length ? navigator.languages : [navigator.language])
    .map(tag => (tag || "").toLowerCase().split("-")[0]).find(valid) || "en";
  const selected = valid(requested) ? requested
    : current === "en" ? "en"
    : valid(saved) ? saved : preferred;
  const detailRoute = location.protocol !== "file:" && document.querySelector("[data-detail-base]");

  function destination(link, explicit) {
    const url = new URL(detailRoute ? location.href : link.href);
    // The path always comes from a build-generated alternate, never a query parameter.
    if (url.protocol !== location.protocol || url.origin !== location.origin) return null;
    url.search = location.search;
    if (explicit || detailRoute) url.searchParams.set("lang", link.dataset.locale);
    else url.searchParams.delete("lang");
    url.hash = location.hash;
    return url;
  }

  if (selected !== current) {
    const alternate = links.find(link => link.dataset.locale === selected);
    const target = alternate && destination(alternate, valid(requested));
    if (target && (target.pathname !== location.pathname || (detailRoute && target.search !== location.search))) {
      location.replace(target.href);
      return;
    }
  }

  // Keep explicit choices across navigation when storage is blocked or isolated per file.
  function carryPreference() {
    for (const link of document.querySelectorAll("a[href]:not([data-locale])")) {
      if (link.getAttribute("href").startsWith("#")) continue;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.protocol !== location.protocol) continue;
      url.searchParams.set("lang", current);
      link.href = url.href;
    }
  }
  if (requested === current && (saved !== current || location.protocol === "file:")) carryPreference();

  function updateLinks() {
    for (const link of links) {
      const target = destination(link, true);
      if (target) link.href = target.href;
    }
  }
  updateLinks();
  window.addEventListener("hashchange", updateLinks);

  for (const link of links) {
    link.addEventListener("click", event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      updateLinks();
      const locale = link.dataset.locale;
      if (!valid(locale)) return;
      try { localStorage.setItem(key, locale); } catch { /* The link carries the choice. */ }
      if (locale === current) {
        event.preventDefault();
        carryPreference();
      }
    });
  }
})();

"use strict";

function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

async function readPublicJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      credentials: "omit", redirect: "error", signal: controller.signal,
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Public catalog request failed");
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

"use strict";

(() => {
  const product = document.querySelector("[data-detail-base]");
  const route = /^\/tools\/(?:en-)?([a-z0-9]+(?:-[a-z0-9]+)*)\/(?:index\.html)?$/.exec(location.pathname);
  if (!product || !route || location.protocol === "file:") return;

  const slug = route[1];
  const english = document.documentElement.lang === "en";
  const base = product.dataset.detailBase;
  const detail = product.querySelector(".detail");
  const status = product.querySelector(".detail-status");
  const fields = ["name", "kind", "category", "tagline", "description", "compatibility"];
  const allowedImages = ["covers/" + slug + ".webp", "screenshots/" + slug + ".jpg"];

  function showStatus(zh, en) {
    detail.hidden = true;
    status.hidden = false;
    status.querySelector("p").textContent = english ? en : zh;
  }

  function downloadLink(download) {
    const url = new URL(download.url);
    const releasePath = /^\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/releases\/(?:latest|tag\/[A-Za-z0-9_.-]+|download\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/;
    if (url.origin !== "https://github.com" || url.username || url.password || url.search || url.hash
        || !releasePath.test(url.pathname) || typeof download.label !== "string" || !download.label.trim()) {
      throw new Error("Unexpected release link");
    }
    const link = element("a", "text-link", download.label);
    link.href = url;
    return link;
  }

  function renderDetail(data) {
    const text = value => typeof value === "string" && value.trim() !== "";
    if (data?.schema_version !== 1 || data.slug !== slug || !fields.every(key => text(data[key]))
        || !["fern", "sky", "apricot", "stone"].includes(data.tone)
        || !Array.isArray(data.platforms) || !data.platforms.length || !data.platforms.every(text)
        || !Array.isArray(data.features) || !data.features.length || !data.features.every(
          feature => Array.isArray(feature) && feature.length === 2 && feature.every(text))
        || !Array.isArray(data.steps) || !data.steps.length || !data.steps.every(text)
        || !Array.isArray(data.downloads) || (!data.downloads.length && !text(data.release_message))
        || (data.image !== null && !allowedImages.includes(data.image))) {
      throw new Error("Invalid product details");
    }

    const downloads = data.downloads.map(downloadLink);
    if (!downloads.length) downloads.push(element("p", "release-status", data.release_message));
    const backup = data.backup_download;
    if (data.downloads.length && text(backup?.label) && text(backup.url)
        && /^https:\/\/pan\.baidu\.com\/s\/[A-Za-z0-9_-]+$/.test(backup.url)) {
      const link = element("a", "text-link", backup.label);
      link.href = backup.url;
      downloads.push(link);
    }
    const features = data.features.map(([label, description]) => {
      const content = element("div");
      content.append(element("dt", "", label), element("dd", "", description));
      return content;
    });
    const screenshot = data.image === "screenshots/" + slug + ".jpg";
    let image;
    if (data.image) {
      image = element("img", screenshot ? "app-screenshot" : "cover");
      image.src = new URL("assets/" + data.image, base);
      image.alt = screenshot ? (english ? data.name + " screenshot" : data.name + " 界面截图") : "";
    } else {
      const initials = Array.from(data.name.replace(/^OpenCGL-/, "")).slice(0, 2).join("");
      image = element("span", "monogram", initials);
      image.setAttribute("aria-hidden", "true");
    }

    for (const node of detail.querySelectorAll("[data-field]")) {
      node.textContent = data[node.dataset.field];
    }
    detail.querySelector("[data-downloads]").replaceChildren(...downloads);
    detail.querySelector(".platform-tags").replaceChildren(...data.platforms.map(name => element("span", "", name)));
    detail.querySelector(".features").replaceChildren(...features);
    const guide = detail.querySelector(".quickstart");
    guide.querySelector("ol").replaceChildren(...data.steps.map(step => element("li", "", step)));
    guide.querySelector("[data-screenshot-originals]")?.remove();
    const plate = detail.querySelector(".detail-plate");
    plate.className = "detail-plate " + data.tone + (screenshot ? " with-screenshot" : "");
    if (screenshot) {
      const preview = element("a", "screenshot-preview");
      preview.href = image.src;
      preview.append(image, element("span", "", english ? "View original image" : "查看原图"));
      plate.replaceChildren(preview);
      const originals = element("div", "detail-actions");
      originals.setAttribute("data-screenshot-originals", "");
      for (const [view, zh, en] of [
        ["install", "安装原图", "Installation image"],
        ["first-use", "首次使用原图", "First-use image"],
      ]) {
        const path = "screenshots/" + slug + "--" + view + ".jpg";
        if (data.screenshot_originals?.[view] !== path) continue;
        const link = element("a", "text-link", english ? en : zh);
        link.href = new URL("assets/" + path, base);
        originals.append(link);
      }
      if (originals.childElementCount) guide.append(originals);
    } else {
      plate.replaceChildren(image);
    }
    const feedback = detail.querySelector("[data-product-feedback]");
    const feedbackURL = new URL(feedback.href);
    feedbackURL.searchParams.set("product", data.name);
    feedback.href = feedbackURL;
    document.title = [data.name, data.tagline, "OpenCGL"].join(" · ");
    detail.hidden = false;
    status.hidden = true;
  }

  async function loadDetail() {
    try {
      const relative = (english ? "en/" : "") + "products/" + slug + "/detail.v1.json";
      const data = await readPublicJson(new URL(relative, base));
      if (data === null) {
        showStatus("找不到这个产品。", "This product could not be found.");
      } else {
        renderDetail(data);
      }
    } catch {
      if (detail.hidden) showStatus("暂时无法读取产品资料，请稍后重试。", "Product details are temporarily unavailable.");
    }
  }

  loadDetail();
})();
