const menuButton = document.querySelector(".menu");
const navigation = document.querySelector("#navigation");

menuButton.addEventListener("click", () => navigation.showModal());
navigation.querySelector(".close").addEventListener("click", () => navigation.close());
matchMedia("(max-width: 850px)").addEventListener("change", event => {
  if (!event.matches && navigation.open) navigation.close();
});

// Sanity（REALIFE CORPORATION）からお知らせを取得して表示する。
// 取得できない場合は、HTMLに書かれた静的なお知らせをそのまま残す。
const SANITY_PROJECT_ID = "39er4blx";
const SANITY_DATASET = "production";
const NEWS_QUERY =
  '*[_type == "news" && siteKey == "corporate"] | order(publishedAt desc)' +
  "{title, category, publishedAt, externalUrl, body, \"slug\": slug.current}";
const HOME_NEWS_QUERY =
  '*[_type == "news" && siteKey == "corporate"] | order(publishedAt desc)[0...3]' +
  "{title, category, publishedAt, externalUrl, \"slug\": slug.current}";

function formatNewsDate(value) {
  if (value == null || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type).value;
  return {
    text: `${get("year")}.${get("month")}.${get("day")}`,
    iso: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

function newsItemElement(item) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  const external =
    typeof item.externalUrl === "string" && /^https?:\/\//.test(item.externalUrl);
  link.href = external
    ? item.externalUrl
    : `news.html?slug=${encodeURIComponent(item.slug || "")}`;

  const date = formatNewsDate(item.publishedAt);
  const time = document.createElement("time");
  if (date) {
    time.dateTime = date.iso;
    time.textContent = date.text;
  }
  const category = document.createElement("span");
  category.className = "news-category";
  category.textContent = item.category || "";
  const title = document.createElement("span");
  title.className = "news-title";
  title.textContent = item.title || "";
  const arrow = document.createElement("span");
  arrow.className = "news-arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = external ? "↗" : "→";

  link.append(time, category, title, arrow);
  li.append(link);
  return li;
}

function renderNewsDetail(item) {
  const archive = document.querySelector(".news-archive");
  if (!archive) return false;
  const title = item.title || "お知らせ";
  document.title = `${title} | 合同会社REALIFE`;
  const heading = document.querySelector(".sub-hero h1");
  if (heading) heading.textContent = title;
  const crumb = document.querySelector(".breadcrumb [aria-current]");
  if (crumb) crumb.textContent = title;

  const article = document.createElement("article");
  const date = formatNewsDate(item.publishedAt);
  const meta = document.createElement("p");
  if (date) {
    const time = document.createElement("time");
    time.dateTime = date.iso;
    time.textContent = date.text;
    meta.append(time, document.createTextNode(item.category ? `　${item.category}` : ""));
  } else if (item.category) {
    meta.textContent = item.category;
  }
  article.append(meta);
  if (typeof item.body === "string" && item.body.trim()) {
    for (const paragraph of item.body.split(/\n{2,}/)) {
      const p = document.createElement("p");
      p.textContent = paragraph.trim();
      article.append(p);
    }
  }
  const back = document.createElement("p");
  const backLink = document.createElement("a");
  backLink.className = "button";
  backLink.href = "news.html";
  backLink.textContent = "お知らせ一覧へ戻る";
  back.append(backLink);
  article.append(back);
  archive.replaceChildren(article);
  return true;
}

async function loadNews() {
  const list = document.querySelector(".news-list");
  if (!list) return;
  const isArchive = location.pathname.endsWith("news.html");
  const url =
    `https://${SANITY_PROJECT_ID}.apicdn.sanity.io/v2025-02-19/data/query/` +
    `${SANITY_DATASET}?query=${encodeURIComponent(isArchive ? NEWS_QUERY : HOME_NEWS_QUERY)}`;
  const response = await fetch(url);
  if (!response.ok) return;
  const { result } = await response.json();
  if (!Array.isArray(result) || result.length === 0) return;

  const slug = new URLSearchParams(location.search).get("slug");
  if (slug && location.pathname.endsWith("news.html")) {
    const item = result.find(entry => entry.slug === slug);
    if (item && renderNewsDetail(item)) return;
  }
  const items = result;
  list.replaceChildren(...items.map(newsItemElement));
}

loadNews().catch(() => {
  // Sanityに接続できない場合は静的なお知らせ表示を維持する。
});
