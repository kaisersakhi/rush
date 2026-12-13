import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { guessEnvironment } from "../src/js/domain/environments.js";
import { nameFromMetadata, sortLinks } from "../src/js/domain/links.js";
import { pageTitle, savePageInto } from "../src/js/domain/pages.js";
import { fuzzyScore } from "../src/js/domain/search.js";
import { looksLikeUrl, normalizeUrl, prettyUrl } from "../src/js/domain/url.js";
import { escapeHtml, html, render } from "../src/js/lib/html.js";
import { timeAgo } from "../src/js/lib/util.js";

describe("normalizeUrl", () => {
  it("adds https to bare hosts and http to local ones", () => {
    assert.equal(normalizeUrl("app.example.com"), "https://app.example.com/");
    assert.equal(normalizeUrl("localhost:3000/admin"), "http://localhost:3000/admin");
  });
  it("rejects blanks and other schemes", () => {
    assert.equal(normalizeUrl("  "), null);
    assert.equal(normalizeUrl("ftp://example.com"), null);
  });
});

describe("looksLikeUrl", () => {
  it("accepts addresses and rejects prose", () => {
    assert.ok(looksLikeUrl("grafana.internal.tools"));
    assert.ok(looksLikeUrl("https://a.io/x"));
    assert.ok(!looksLikeUrl("hello world"));
    assert.ok(!looksLikeUrl("notes"));
  });
});

describe("prettyUrl", () => {
  it("drops the scheme, www and trailing slash", () => {
    assert.equal(prettyUrl("https://www.acme.io/docs/"), "acme.io/docs");
  });
});

describe("guessEnvironment", () => {
  const cases = {
    "http://localhost:3000": "local",
    "https://api.internal": "local",
    "https://admin.staging.acme.io": "staging",
    "https://api-stg.acme.io": "staging",
    "https://shop-git-checkout-acme.vercel.app": "preview",
    "https://logs.dev.acme.io": "dev",
    "https://uat.acme.io": "qa",
    "https://admin.acme.io": null,
    "https://devtools.acme.io": null,
  };
  for (const [url, env] of Object.entries(cases)) {
    it(`${url} → ${env}`, () => assert.equal(guessEnvironment(url), env));
  }
});

describe("nameFromMetadata", () => {
  it("prefers the declared site name", () => {
    assert.equal(nameFromMetadata({ site_name: "GitHub", title: "Whatever", url: "https://github.com" }), "GitHub");
  });
  it("skips generic title parts like 'Sign in'", () => {
    assert.equal(nameFromMetadata({ title: "Sign in · Acme Admin", url: "https://a.io" }), "Acme Admin");
    assert.equal(nameFromMetadata({ title: "Dashboard | Vercel", url: "https://v.com" }), "Vercel");
  });
  it("falls back to the host", () => {
    assert.equal(nameFromMetadata({ title: "", url: "https://www.acme.io/x" }), "acme.io");
  });
});

describe("sortLinks", () => {
  const links = [
    { name: "beta", order: 2, openCount: 5, lastOpenedAt: 10 },
    { name: "Alpha", order: 1, openCount: 1, lastOpenedAt: 30 },
    { name: "gamma", order: 3, openCount: 9, lastOpenedAt: null },
  ];
  const names = (by) => sortLinks(links, by).map((l) => l.name);
  it("sorts each way without mutating the input", () => {
    assert.deepEqual(names("manual"), ["Alpha", "beta", "gamma"]);
    assert.deepEqual(names("name"), ["Alpha", "beta", "gamma"]);
    assert.deepEqual(names("recent"), ["Alpha", "beta", "gamma"]);
    assert.deepEqual(names("frequent"), ["gamma", "beta", "Alpha"]);
    assert.equal(links[0].name, "beta");
  });
});

describe("fuzzyScore", () => {
  it("ranks prefix over word-start over scattered letters", () => {
    const prefix = fuzzyScore("graf", "grafana");
    const wordStart = fuzzyScore("graf", "acme grafana");
    const scattered = fuzzyScore("gfn", "grafana");
    assert.ok(prefix > wordStart && wordStart > scattered && scattered > 0);
  });
  it("returns -1 for no match or empty text", () => {
    assert.equal(fuzzyScore("xyz", "grafana"), -1);
    assert.equal(fuzzyScore("a", undefined), -1);
  });
});

describe("html", () => {
  it("escapes values but keeps nested templates", () => {
    const name = '<img onerror="x">';
    assert.equal(String(html`<b>${name}</b>`), `<b>${escapeHtml(name)}</b>`);
    assert.equal(String(html`<p>${html`<i>ok</i>`}</p>`), "<p><i>ok</i></p>");
  });
  it("renders nothing for false/null so `cond && html` works", () => {
    assert.equal(String(html`[${false}${null}${undefined}${["a", "b"]}]`), "[ab]");
  });
});

describe("render", () => {
  it("joins arrays of templates without separators", () => {
    const element = { innerHTML: "" };
    render(element, [html`<i>a</i>`, html`<i>b</i>`]);
    assert.equal(element.innerHTML, "<i>a</i><i>b</i>");
  });
});

describe("timeAgo", () => {
  const now = Date.UTC(2026, 0, 10);
  it("describes elapsed time", () => {
    assert.equal(timeAgo(null, now), "Never");
    assert.equal(timeAgo(now - 5_000, now), "Just now");
    assert.equal(timeAgo(now - 5 * 60_000, now), "5 min ago");
    assert.equal(timeAgo(now - 86_400_000, now), "Yesterday");
  });
});

describe("savePageInto", () => {
  it("adds a page, then brings the same address back to the top as unread", () => {
    const pages = [];
    const first = savePageInto(pages, { url: "https://a.io/", title: "A", list: "later" }, { now: 1, id: "1" });
    assert.equal(first.isNew, true);
    first.page.readAt = 5;

    const again = savePageInto(pages, { url: "https://a.io/", title: "", list: "later" }, { now: 9, id: "2" });
    assert.equal(again.isNew, false);
    assert.equal(again.page.id, "1");
    assert.equal(again.page.savedAt, 9);
    assert.equal(again.page.readAt, null);
    assert.equal(again.page.title, "A");
    assert.equal(pages.length, 1);
  });

  it("files a page in the folder given, and keeps it there when saved again without one", () => {
    const pages = [];
    const { page } = savePageInto(pages, { url: "https://a.io/", list: "bookmarks", folderId: "f1" }, { id: "1" });
    assert.equal(page.folderId, "f1");
    savePageInto(pages, { url: "https://a.io/", list: "bookmarks", folderId: null }, { id: "2" });
    assert.equal(page.folderId, "f1");
    savePageInto(pages, { url: "https://a.io/", list: "bookmarks", folderId: "f2" }, { id: "3" });
    assert.equal(page.folderId, "f2");
  });

  it("keeps the same address in different lists apart", () => {
    const pages = [];
    savePageInto(pages, { url: "https://a.io/", list: "later" }, { id: "1" });
    savePageInto(pages, { url: "https://a.io/", list: "bookmarks" }, { id: "2" });
    assert.equal(pages.length, 2);
  });
});

describe("pageTitle", () => {
  it("falls back to the address", () => {
    assert.equal(pageTitle({ title: "", url: "https://www.a.io/post/" }), "a.io/post");
  });
});
