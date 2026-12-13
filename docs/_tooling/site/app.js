"use strict";
(function () {
  const input = document.getElementById("doc-search");
  const list = document.getElementById("search-results");
  const status = document.getElementById("search-status");
  if (!input || !list || !status || !Array.isArray(window.DIATAXIS_SEARCH)) return;
  const root = document.body.dataset.root || "";
  const pages = window.DIATAXIS_SEARCH.map(function (page) {
    return Object.assign({}, page, {
      searchable: [page.title, page.summary, page.type, page.text].join("\n").toLocaleLowerCase()
    });
  });
  input.addEventListener("input", function () {
    const query = input.value.trim().toLocaleLowerCase();
    list.replaceChildren();
    if (!query) {
      list.hidden = true;
      status.textContent = "";
      return;
    }
    const words = query.split(/\s+/);
    const matches = pages.filter(function (page) {
      return words.every(function (word) { return page.searchable.includes(word); });
    });
    matches.sort(function (a, b) {
      return Number(b.title.toLocaleLowerCase().includes(query)) - Number(a.title.toLocaleLowerCase().includes(query));
    });
    const shown = matches.slice(0, 20);
    shown.forEach(function (page) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      const summary = document.createElement("p");
      link.href = root + page.path;
      link.textContent = page.title;
      summary.textContent = page.summary;
      item.append(link, summary);
      list.append(item);
    });
    list.hidden = shown.length === 0;
    status.textContent = matches.length === 0 ? "No matching pages." :
      matches.length + (matches.length === 1 ? " matching page." : " matching pages.") +
      (matches.length > shown.length ? " Showing the first " + shown.length + "." : "");
  });
}());
