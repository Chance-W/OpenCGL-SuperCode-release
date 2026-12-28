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

  function destination(link, explicit) {
    const url = new URL(link.href);
    // The path always comes from a build-generated alternate, never a query parameter.
    if (url.protocol !== location.protocol || url.origin !== location.origin) return null;
    url.search = location.search;
    if (explicit) url.searchParams.set("lang", link.dataset.locale);
    else url.searchParams.delete("lang");
    url.hash = location.hash;
    return url;
  }

  if (selected !== current) {
    const alternate = links.find(link => link.dataset.locale === selected);
    const target = alternate && destination(alternate, valid(requested));
    if (target && target.pathname !== location.pathname) {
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

function bindDirectory(search, filters) {
  const buttons = [...filters.querySelectorAll("button")];
  const cards = [...document.querySelectorAll(".tool-card")];
  const empty = document.querySelector(".empty");
  const statusLine = document.querySelector(".results");
  const english = document.documentElement.lang === "en";
  let category = "";

  function refresh() {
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

  buttons.forEach(button => button.addEventListener("click", () => {
    category = button.dataset.category;
    refresh();
  }));
  search.addEventListener("input", refresh);
  document.querySelector("#reset").addEventListener("click", () => {
    search.value = "";
    category = "";
    refresh();
    search.focus();
  });
  search.closest("label").hidden = false;
  filters.hidden = false;
}

const search = document.querySelector("#search");
const filters = document.querySelector(".filters");
if (search && filters) bindDirectory(search, filters);
