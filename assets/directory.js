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

function bindDirectory(search, filters) {
  const empty = document.querySelector(".empty");
  const statusLine = document.querySelector(".results");
  const english = document.documentElement.lang === "en";
  let category = "";

  function refresh() {
    const buttons = [...filters.querySelectorAll("button")];
    const cards = document.querySelectorAll(".tool-card");
    if (!buttons.some(button => button.dataset.category === category)) category = "";
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const card of cards) {
      const text = card.dataset.search;
      const visible = (!category || card.dataset.category === category) && words.every(word => text.includes(word));
      card.hidden = !visible;
      if (visible) matches++;
    }
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.category === category)));
    const resultText = english ? `${matches} ${matches === 1 ? "tool" : "tools"} found` : `找到 ${matches} 款工具`;
    statusLine.textContent = (category || words.length) ? resultText : "";
    empty.hidden = matches !== 0;
  }

  filters.addEventListener("click", event => {
    const button = event.target.closest("button[data-category]");
    if (!button || !filters.contains(button)) return;
    category = button.dataset.category;
    refresh();
  });
  search.addEventListener("input", refresh);
  document.querySelector("#reset").addEventListener("click", () => {
    search.value = "";
    category = "";
    refresh();
    search.focus();
  });
  search.closest("label").hidden = false;
  filters.hidden = false;
  return refresh;
}

function catalogProducts(catalog, locale) {
  const products = catalog?.locales?.[locale];
  const seen = new Set();
  const fields = ["name", "category", "tagline", "summary", "search"];
  const tones = ["fern", "sky", "apricot", "stone"];
  const text = value => typeof value === "string" && value.trim() !== "";
  if (catalog?.schema_version !== 1 || !Array.isArray(products) || !products.length) {
    throw new Error("Unknown product catalog");
  }
  for (const product of products) {
    if (typeof product?.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug)
        || seen.has(product.slug) || !fields.every(field => text(product[field]))
        || !tones.includes(product.tone) || !Array.isArray(product.platforms)
        || !product.platforms.length || !product.platforms.every(text)
        || typeof product.icon !== "boolean" || typeof product.cover !== "boolean") {
      throw new Error("Invalid product catalog");
    }
    seen.add(product.slug);
  }
  return products;
}

function productURL(locale, slug) {
  const url = new URL("/tools/" + slug + "/", location.origin);
  url.searchParams.set("lang", locale);
  return url;
}

function catalogImage(base, path, className, width, height) {
  const img = element("img", className);
  img.src = new URL(path, base);
  img.alt = "";
  img.width = width;
  img.height = height;
  img.loading = "lazy";
  return img;
}

function catalogCard(product, base, locale, pricing) {
  const card = element("article", "tool-card " + product.tone);
  card.id = product.slug;
  card.dataset.category = product.category;
  card.dataset.search = product.search.toLocaleLowerCase();
  const link = element("a", "card-link");
  link.href = productURL(locale, product.slug);
  link.setAttribute("aria-label", locale === "en" ? "About " + product.name : "查看" + product.name + "介绍");
  const poster = element("div", "poster");
  if (product.cover) {
    poster.append(catalogImage(base, "assets/covers/" + product.slug + ".webp", "cover", 508, 670));
  } else {
    const initials = Array.from(product.name.replace(/^OpenCGL-/, "")).slice(0, 2).join("");
    const monogram = element("span", "monogram", initials);
    monogram.setAttribute("aria-hidden", "true");
    poster.append(monogram);
  }
  poster.append(element("span", "category", product.category), element("h3", "", product.name));
  const content = element("div", "card-body");
  const tagline = element("div", "tagline");
  if (product.icon) {
    tagline.append(catalogImage(base, "assets/icons/" + product.slug + ".png", "app-icon", 32, 32));
  }
  tagline.append(element("strong", "", product.tagline));
  const tags = element("div", "platform-tags");
  tags.append(...product.platforms.map(platform => element("span", "", platform)));
  content.append(tagline, element("p", "", product.summary), tags);
  link.append(poster, content);
  card.append(link);
  if (pricing) card.append(pricing);
  return card;
}

async function loadCatalog(section, filters, refresh) {
  const locale = document.documentElement.lang === "en" ? "en" : "zh";
  const base = section.dataset.catalogBase;
  try {
    const products = catalogProducts(await readPublicJson(new URL("catalog.v1.json", base)), locale);
    const cards = section.querySelector(".cards");
    const pricing = new Map([...cards.children].map(card => [card.id, card.querySelector(".card-pricing")]));
    const nextCards = products.map(product => catalogCard(product, base, locale, pricing.get(product.slug)?.cloneNode(true)));
    const categories = [...new Set(products.map(product => product.category))];
    const buttons = categories.map(category => {
      const button = element("button", "", category);
      button.type = "button";
      button.dataset.category = category;
      return button;
    });
    const byPlatform = new Map();
    for (const product of products) {
      for (const platform of product.platforms) {
        if (!byPlatform.has(platform)) byPlatform.set(platform, []);
        byPlatform.get(platform).push(product);
      }
    }
    const platforms = [...byPlatform].map(([platform, supported]) => {
      const heading = element("h3", "", platform);
      const links = element("p");
      for (const product of supported) {
        if (links.childNodes.length) links.append(" · ");
        const link = element("a", "", product.name);
        link.href = productURL(locale, product.slug);
        links.append(link);
      }
      const group = element("div");
      group.append(heading, links);
      return group;
    });

    cards.replaceChildren(...nextCards);
    filters.replaceChildren(filters.firstElementChild, ...buttons);
    document.querySelector(".systems").replaceChildren(...platforms);
    section.querySelector("#directory-title small").textContent = locale === "en"
      ? String(products.length) : products.length + " 款";
    refresh();
  } catch {
    // The built-in catalog stays usable if the remote catalog is unavailable.
  }
}

const search = document.querySelector("#search");
const filters = document.querySelector(".filters");
if (search && filters) {
  const refresh = bindDirectory(search, filters);
  const section = document.querySelector("[data-catalog-base]");
  if (section && location.protocol !== "file:") {
    const locale = document.documentElement.lang === "en" ? "en" : "zh";
    for (const link of document.querySelectorAll("a[data-product]")) {
      link.href = productURL(locale, link.dataset.product);
    }
    loadCatalog(section, filters, refresh);
  }
}
