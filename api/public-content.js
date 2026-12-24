const { readFile } = require("node:fs/promises");
const path = require("node:path");

const origin = "https://realife-corporate.vercel.app";
const endpoint = "https://39er4blx.apicdn.sanity.io/v2025-02-19/data/query/production";
const publishable = "defined(slug.current) && defined(publishedAt) && publishedAt <= now()";
const groups = {
  news: { filter: '_type == "news" && siteKey == "corporate"', label: "お知らせ", type: "NewsArticle" },
  insights: { filter: '_type == "article" && (!defined(siteKey) || siteKey == "corporate")', label: "記事", type: "Article" },
};
const commonFields = 'title, seoTitle, seoDescription, noindex, seoNoIndex, publishedAt, "updatedAt": _updatedAt, category, "slug": slug.current, externalUrl';
const articleFields = '"excerpt": summary, "author": select(defined(author->name) => author->name, author), "image": thumbnail.asset->url, "imageAlt": thumbnail.alt, body, "blocks": body[]{..., _type == "image" => {"url": asset->url, alt}}';

const readTemplate = (filename) => readFile(path.join(__dirname, "..", filename), "utf8");
const text = (value) => typeof value === "string" ? value : "";
const escape = (value) => text(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
// 日本時間の日付
const dateLabel = (value) => {
  const date = new Date(text(value));
  return (Number.isNaN(date.getTime()) ? text(value) : new Date(date.getTime() + 9 * 3600000).toISOString()).slice(0, 10).replaceAll("-", ".");
};
const detailPath = (kind, slug) => "/" + kind + ".html?" + new URLSearchParams({ slug });
const isNoindex = (item) => item.noindex === true || item.seoNoIndex === true;

async function query(expression, params = {}) {
  const url = new URL(endpoint);
  url.searchParams.set("query", expression);
  url.searchParams.set("perspective", "published");
  for (const [key, value] of Object.entries(params)) url.searchParams.set("$" + key, JSON.stringify(value));
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("Sanity unavailable");
  return (await response.json()).result;
}

function safeUrl(value, protocols) {
  if (!text(value).trim()) return "";
  try {
    const url = new URL(value, origin);
    return protocols.includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function imageUrl(value) {
  const url = safeUrl(value, ["https:"]);
  if (!url || new URL(url).hostname !== "cdn.sanity.io") return "";
  const image = new URL(url);
  image.searchParams.set("w", "1200");
  image.searchParams.set("fit", "max");
  image.searchParams.set("auto", "format");
  return image.href;
}

function paragraphText(value) {
  const parts = [];
  let cursor = 0;
  for (const match of value.matchAll(/\[([^\[\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    const href = safeUrl(match[2], ["https:", "http:"]);
    if (!href) continue;
    parts.push(escape(value.slice(cursor, match.index)),
      '<a href="' + escape(href) + '" rel="noopener">' + escape(match[1]) + "</a>");
    cursor = match.index + match[0].length;
  }
  parts.push(escape(value.slice(cursor)));
  return parts.join("");
}

function lines(raw) {
  const out = [];
  let list = null;
  const close = () => { if (list) out.push("</" + list + ">"); list = null; };
  for (const line of raw.split(/\r?\n/)) {
    const bullet = line.match(/^\s*[・･]\s*(.+)$/);
    const number = line.match(/^\s*\d+[.．]\s*(.+)$/);
    const kind = bullet ? "ul" : number ? "ol" : "";
    if (kind) {
      if (list !== kind) { close(); out.push("<" + kind + ' class="post-list">'); list = kind; }
      out.push("<li>" + escape((bullet || number)[1].trim()) + "</li>");
    } else if (line.trim()) {
      close();
      out.push("<p>" + paragraphText(line.trim()) + "</p>");
    }
  }
  close();
  return out.join("");
}

function paragraphs(body) {
  return text(body).split(/\r?\n\s*\r?\n/).filter((paragraph) => paragraph.trim())
    .map((paragraph) => {
      const trimmed = paragraph.trim();
      if (/^■\s*/.test(trimmed)) return "<h2>" + escape(trimmed.replace(/^■\s*/, "")) + "</h2>";
      if (/^▼\s*/.test(trimmed)) {
        const [heading, ...rest] = trimmed.replace(/^▼\s*/, "").split(/\r?\n/);
        return "<h3>" + escape(heading) + "</h3>" + lines(rest.join("\n"));
      }
      const figure = trimmed.match(/^◇\s*(\S+)(?:\s*\|\s*(.*))?$/);
      if (figure) {
        const src = imageUrl(figure[1]);
        const alt = (figure[2] || "").trim();
        if (src) return '<figure class="post-figure post-photo"><img src="' + escape(src) + '" alt="' + escape(alt) + '" loading="lazy"></figure>';
        return "";
      }
      if (/^※/.test(trimmed)) return '<p class="post-note">' + escape(trimmed).replace(/\r?\n/g, "<br>") + "</p>";
      return lines(trimmed);
    }).join("");
}

function spans(block) {
  const definitions = new Map((block.markDefs || []).map((definition) => [definition._key, definition]));
  return (block.children || []).filter((child) => child._type === "span").map((child) => {
    let rendered = escape(child.text);
    for (const mark of child.marks || []) {
      const definition = definitions.get(mark);
      if (mark === "strong" || mark === "em") rendered = "<" + mark + ">" + rendered + "</" + mark + ">";
      if (definition?._type === "link") {
        const href = safeUrl(definition.href, ["https:", "http:", "mailto:", "tel:"]);
        if (href) rendered = '<a href="' + escape(href) + '" rel="noopener">' + rendered + "</a>";
      }
    }
    return rendered;
  }).join("");
}

function renderBody(blocks, body) {
  if (!Array.isArray(blocks)) return paragraphs(body);
  const fragments = [];
  let list = "";
  const closeList = () => {
    if (list) fragments.push("</" + list + ">");
    list = "";
  };
  for (const block of blocks) {
    if (block._type === "image") {
      closeList();
      const src = imageUrl(block.url);
      if (src) fragments.push('<figure class="post-figure"><img src="' + escape(src) + '" alt="' + escape(block.alt) + '" loading="lazy"></figure>');
      continue;
    }
    if (block._type !== "block") continue;
    const contents = spans(block);
    if (!contents) continue;
    if (block.listItem) {
      const tag = block.listItem === "number" ? "ol" : "ul";
      if (list !== tag) {
        closeList();
        list = tag;
        fragments.push("<" + tag + ">");
      }
      fragments.push("<li>" + contents + "</li>");
    } else {
      closeList();
      const tag = ["h2", "h3", "h4", "blockquote"].includes(block.style) ? block.style : "p";
      fragments.push("<" + tag + ">" + contents + "</" + tag + ">");
    }
  }
  closeList();
  return fragments.join("\n");
}

function backLink(kind, label) {
  return '<a class="button" href="/' + kind + '.html">' + label + '一覧へ戻る<span aria-hidden="true">→</span></a>';
}

function pageHtml(template, title, description, canonical, image, schema, body, noindex, seoTitle = title) {
  const websiteTitle = seoTitle + " | 合同会社REALIFE";
  const fields = [
    '<title>' + escape(websiteTitle) + '</title>',
    '<meta name="description" content="' + escape(description) + '">',
    '<meta property="og:type" content="article">',
    '<meta property="og:title" content="' + escape(websiteTitle) + '">',
    '<meta property="og:description" content="' + escape(description) + '">',
    '<meta property="og:image" content="' + escape(image) + '">',
    '<meta property="og:url" content="' + escape(canonical) + '">',
    '<meta property="og:site_name" content="合同会社REALIFE">',
    '<meta property="og:locale" content="ja_JP">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + escape(websiteTitle) + '">',
    '<meta name="twitter:description" content="' + escape(description) + '">',
    '<meta name="twitter:image" content="' + escape(image) + '">',
  ];
  if (noindex) fields.push('<meta name="robots" content="noindex">');
  return template
    .replace(/<title>[^<]*<\/title>[\s\S]*?<meta name="twitter:image"[^>]*>/, () => fields.join("\n"))
    .replace(/<link rel="canonical"[^>]*>/, () => '<link rel="canonical" href="' + escape(canonical) + '">')
    .replace(/<script type="application\/ld\+json">[^<]*<\/script>/, () => schema
      ? '<script type="application/ld+json">' + JSON.stringify(schema).replaceAll("<", "\\u003c") + '</script>'
      : "")
    .replace(/<h1>[^<]*<\/h1>/, () => "<h1>" + escape(title) + "</h1>")
    .replace(/<span aria-current="page">([^<]+)<\/span>/, (_, label) =>
      '<a href="' + escape(new URL(canonical).pathname) + '">' + label + '</a>'
      + ' <span aria-hidden="true">/</span> <span aria-current="page">' + escape(title) + '</span>')
    .replace(/<div class="wrap prose news-archive">[\s\S]*?(?=<\/main>)/, () =>
      '<div class="wrap prose news-archive"><article class="post" data-cms-detail>' + body + '</article></div>\n');
}

function renderPost(template, item, kind, group, related) {
  const url = origin + detailPath(kind, item.slug);
  const description = (text(item.seoDescription) || text(item.excerpt) || text(item.body).replace(/\s+/g, " ") || item.title).trim().slice(0, 170);
  const image = imageUrl(item.image);
  const author = text(item.author).trim();
  const crumbs = [["トップ", origin + "/"], [group.label, origin + "/" + kind + ".html"], [item.title, url]];
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": group.type,
        "@id": url + "#article",
        mainEntityOfPage: url,
        headline: item.title,
        description,
        datePublished: item.publishedAt,
        dateModified: item.updatedAt || item.publishedAt,
        publisher: { "@type": "Organization", "@id": origin + "/#organization", name: "合同会社REALIFE" },
        ...(author ? { author: { "@type": "Person", name: author } } : {}),
        ...(image ? { image: [image] } : {}),
        inLanguage: "ja",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map(([name, href], index) => ({ "@type": "ListItem", position: index + 1, name, item: href })),
      },
    ],
  };
  const metadata = '<p class="post-meta"><time datetime="' + escape(item.publishedAt) + '">' + dateLabel(item.publishedAt) + "</time>"
    + (item.updatedAt && dateLabel(item.updatedAt) !== dateLabel(item.publishedAt) ? "　更新 " + dateLabel(item.updatedAt) : "")
    + "　" + escape(item.category || group.label) + (author ? "　" + escape(author) : "") + "</p>";
  const thumbnail = image ? '<img class="post-thumb" src="' + escape(image) + '" alt="' + escape(item.imageAlt) + '">' : "";
  const links = related.length ? '<h2>関連記事</h2><ul class="insight-list">' + related.map((post) =>
    '<li><a href="' + escape(detailPath(kind, post.slug)) + '">' + escape(post.title) + '</a></li>').join("") + "</ul>" : "";
  let bodyText = item.body;
  let eyebrow = "";
  if (!Array.isArray(item.blocks) && typeof bodyText === "string") {
    const m = bodyText.match(/^\s*◆\s*([^\r\n]{1,60})\s*(?:\r?\n|$)/);
    if (m) { eyebrow = '<p class="eyebrow">' + escape(m[1].trim()) + "</p>"; bodyText = bodyText.slice(m[0].length); }
  }
  const isInsight = kind === "insights";
  const intro = isInsight
    ? "<h1>" + escape(item.title) + "</h1>" + metadata + thumbnail + eyebrow
    : eyebrow + metadata + thumbnail;
  const body = intro + renderBody(item.blocks, bodyText) + links + backLink(kind, group.label);
  const layout = isInsight
    ? template.replace(/<main id="main">\s*<header class="sub-hero">[\s\S]*?<\/header>/, '<main id="main" class="insight-detail">')
    : template;
  return pageHtml(layout, item.title, description, url, image || origin + "/assets/city.webp", schema, body, isNoindex(item), text(item.seoTitle).trim() || item.title);
}

async function sitemap(res) {
  const original = await readTemplate("sitemap.xml");
  try {
    const filters = Object.values(groups).map((group) => "(" + group.filter + ")").join(" || ");
    const documents = await query('*[(' + filters + ') && ' + publishable
      + ' && coalesce(noindex,false) != true && coalesce(seoNoIndex,false) != true]{_type,"slug":slug.current,externalUrl}');
    if (!Array.isArray(documents)) throw new Error("Invalid sitemap data");
    const locations = new Set(documents.filter((item) => !text(item.externalUrl).trim()).map((item) =>
      origin + detailPath(item._type === "news" ? "news" : "insights", item.slug)));
    const additions = [...locations].map((url) => "<url><loc>" + escape(url) + "</loc></url>").join("\n");
    res.setHeader("Cache-Control", "public, s-maxage=300");
    return res.status(200).send(original.replace("</urlset>", () => additions + "</urlset>"));
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(original);
  }
}

module.exports = async (req, res) => {
  if (!["GET", "HEAD"].includes(req.method)) {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).end();
  }
  const { kind, slug } = req.query;
  if (kind === "sitemap") {
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    return sitemap(res);
  }
  if (kind !== "news" && kind !== "insights") return res.status(404).end();
  const group = groups[kind];
  const template = await readTemplate(kind + ".html");
  const canonical = typeof slug === "string" ? origin + detailPath(kind, slug) : origin + "/" + kind + ".html";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  const messagePage = (status, title, message) => res.status(status).send(
    pageHtml(template, title, message, canonical, origin + "/assets/city.webp", null,
      "<p>" + escape(message) + "</p>" + backLink(kind, group.label), status === 404));
  if (typeof slug !== "string" || !slug.trim() || slug.length > 200) {
    return messagePage(404, "ページが見つかりません", "指定されたページは公開されていません。");
  }

  try {
    const filter = group.filter + " && " + publishable;
    const fields = commonFields + (kind === "news" ? ", body" : "," + articleFields);
    const item = await query("*[" + filter + " && slug.current == $slug][0]{" + fields + "}", { slug });
    if (!item || !text(item.title).trim()) {
      return messagePage(404, "ページが見つかりません", "指定されたページは公開されていません。");
    }
    let related = [];
    if (kind === "insights" && item.category) {
      related = await query("*[" + filter + " && slug.current != $slug && category == $category] | order(publishedAt desc)[0...3]{title,\"slug\":slug.current}",
        { slug, category: item.category }).catch(() => []);
    }
    const html = renderPost(template, item, kind, group, Array.isArray(related) ? related : []);
    res.setHeader("Cache-Control", "public, s-maxage=120");
    return res.status(200).send(html);
  } catch {
    res.setHeader("Retry-After", "120");
    return messagePage(503, "一時的に表示できません", "現在、記事を取得できません。時間をおいて再度お試しください。");
  }
};
