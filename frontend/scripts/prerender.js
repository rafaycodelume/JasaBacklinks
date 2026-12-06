import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { loadEnv } from "vite";
import { SERVICE_PAGES_DATA } from "../src/data/serviceCatalog.js";

const root = process.cwd();
const outputDirectory = path.join(root, "dist");
const env = loadEnv("production", root, "");
const siteUrl = (
  env.VITE_SITE_URL ||
  process.env.VITE_SITE_URL ||
  "https://www.jasabacklinks.net"
).replace(/\/$/, "");
const configuredBackendUrl =
  env.VITE_BACKEND_URL || process.env.VITE_BACKEND_URL || "";
const backendUrl =
  /^https?:\/\//i.test(configuredBackendUrl) &&
  !/localhost|127\.0\.0\.1/i.test(configuredBackendUrl)
    ? configuredBackendUrl.replace(/\/$/, "")
    : "https://jasabacklinks.onrender.com";
const sitemap = await readFile(
  path.join(root, "public", "sitemap.xml"),
  "utf8",
);
const sitemapUrls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(
  ([, location]) => new URL(location),
);

const blogResponse = await fetch(`${backendUrl}/api/blogs`, {
  signal: AbortSignal.timeout(60_000),
});
if (!blogResponse.ok) {
  throw new Error(
    `Could not load published blogs for prerendering: HTTP ${blogResponse.status}`,
  );
}
const blogPayload = await blogResponse.json();
if (!Array.isArray(blogPayload)) {
  throw new Error(
    "The blog API returned an invalid response during prerendering.",
  );
}
const blogPosts = blogPayload.filter(
  (post) => post?.status === "published" && typeof post.slug === "string",
);
for (const post of blogPosts) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(post.slug)) {
    throw new Error(`Published blog has an invalid URL slug: ${post.slug}`);
  }
}

if (
  sitemapUrls.length === 0 ||
  sitemapUrls.some((url) => url.origin !== new URL(siteUrl).origin)
) {
  throw new Error(
    `Sitemap URLs must use the configured canonical host ${siteUrl}`,
  );
}

const routes = new Set(
  sitemapUrls.map((url) => url.pathname.replace(/\/$/, "") || "/"),
);
for (const post of blogPosts) {
  routes.add(`/blog/${encodeURIComponent(post.slug)}`);
}
for (const service of SERVICE_PAGES_DATA) {
  routes.add(`/services/${service.slug}`);
}

const staticPages = {
  "/": {
    title: "Jasa Backlinks | SEO Link Building Services",
    description:
      "Scale your Google rankings with Jasa Backlinks (by Digital Goal). Verified DA/DR 50+ Homepage PBN Posts, Sidebar Blogrolls, .ID Regional, and .EDU/.GOV backlinks starting at $1/link.",
  },
  "/services": {
    title: "Services | Jasa Backlinks",
    description:
      "Explore all 13 verified DA/DR 50+ link building services, including Real-Traffic Guest Posting, Homepage PBN Posts, Sidebar Blogrolls, .ID Regional Links, and EDU/GOV backlinks.",
  },
  "/about": {
    title: "About | Jasa Backlinks",
    description:
      "Learn how Jasa Backlinks and Digital Goal engineer footprint-free DA/DR 50+ private link infrastructure for global SEO agencies and enterprise brands.",
  },
  "/contact": {
    title: "Contact | Jasa Backlinks",
    description:
      "Connect with our 24/7 SEO agency desk via WhatsApp, Telegram, or official support email for bulk orders and white-label link building campaigns.",
  },
  "/blog": {
    title: "SEO & Authority Link Building Blog | Jasa Backlinks",
    description:
      "Read technical SEO guides, DA/DR 50+ PBN case studies, .ID regional ranking strategies, and .EDU/.GOV authority insights from Digital Goal.",
  },
  "/privacy": {
    title: "Privacy Policy | Jasa Backlinks",
    description:
      "Read the Jasa Backlinks and Digital Goal Privacy Policy, payment security standards, and strict white-label agency non-disclosure guarantees.",
  },
  "/privacy-policy": {
    title: "Privacy Policy | Jasa Backlinks",
    description:
      "Read the Jasa Backlinks and Digital Goal Privacy Policy, payment security standards, and strict white-label agency non-disclosure guarantees.",
  },
  "/terms": {
    title: "Terms of Service | Jasa Backlinks",
    description:
      "Review our Terms of Service, DA/DR 50+ metric guarantees, 5-7 day turnaround SLAs, and 12-month link replacement policy.",
  },
  "/terms-of-service": {
    title: "Terms of Service | Jasa Backlinks",
    description:
      "Review our Terms of Service, DA/DR 50+ metric guarantees, 5-7 day turnaround SLAs, and 12-month link replacement policy.",
  },
};

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const plainText = (value = "") =>
  String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

function safeBlogHtml(value = "") {
  return String(value)
    .replace(
      /<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      "",
    )
    .replace(
      /<(script|style|iframe|object|embed|form|svg|math)\b[^>]*\/?>/gi,
      "",
    )
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /\s+(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript):[\s\S]*?\2/gi,
      "",
    )
    .replace(/\s+src\s*=\s*(["'])data:image\/[\s\S]*?\1/gi, "");
}

function getPostRoute(route) {
  if (!route.startsWith("/blog/")) return null;
  let slug;
  try {
    slug = decodeURIComponent(route.slice("/blog/".length));
  } catch {
    return null;
  }
  return blogPosts.find((post) => post.slug === slug) || null;
}

function getRouteContent(route) {
  if (route === "/") {
    return {
      ...staticPages[route],
      content: `
        <main>
          <section>
            <h1>Jasa Backlinks — SEO Link Building Services</h1>
            <p>Explore our guest posting, homepage placements, regional .ID links, and managed SEO packages.</p>
            <p><a href="/services">Browse all SEO and backlink services</a></p>
          </section>
          <section>
            <h2>Popular backlink services</h2>
            <ul>${SERVICE_PAGES_DATA.slice(0, 6)
              .map(
                (service) =>
                  `<li><a href="/services/${encodeURIComponent(service.slug)}">${escapeHtml(service.name)}</a> — ${escapeHtml(service.desc)}</li>`,
              )
              .join("")}</ul>
            <p><a href="/services">See all ${SERVICE_PAGES_DATA.length} services</a></p>
          </section>
        </main>`,
    };
  }

  if (route === "/services") {
    return {
      ...staticPages[route],
      content: `
        <main>
          <nav aria-label="Breadcrumb"><a href="/">Home</a> &gt; Services</nav>
          <h1>SEO &amp; Backlink Building Services</h1>
          <p>Compare our ${SERVICE_PAGES_DATA.length} link building services, review their features, and choose a package.</p>
          <ul>${SERVICE_PAGES_DATA.map((service) => `<li><article><h2><a href="/services/${encodeURIComponent(service.slug)}">${escapeHtml(service.name)}</a></h2><p>${escapeHtml(service.desc)}</p><p>${escapeHtml(service.metric)} · Starting at $${service.price.toFixed(2)} per ${escapeHtml(service.unitLabel)}</p></article></li>`).join("")}</ul>
        </main>`,
    };
  }

  if (route === "/blog") {
    const cards = blogPosts
      .map((post) => {
        const title = post.seoTitle || post.title;
        const excerpt = plainText(post.excerpt || post.title);
        return `<article><h2><a href="/blog/${encodeURIComponent(post.slug)}">${escapeHtml(title)}</a></h2><p>${escapeHtml(excerpt)}</p><p>${escapeHtml(post.publishedAt || "")}${post.readTime ? ` · ${escapeHtml(post.readTime)}` : ""}</p></article>`;
      })
      .join("\n");
    return {
      ...staticPages[route],
      content: `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> &gt; Blog</nav><h1>SEO &amp; Authority Link Building Blog</h1><p>Guides, case studies, and practical insights from Jasa Backlinks.</p><section>${cards}</section></main>`,
    };
  }

  const post = getPostRoute(route);
  if (post) {
    const title = `${post.seoTitle || post.title} | Jasa Backlinks Blog`;
    const description = plainText(post.excerpt || post.title).slice(0, 300);
    const articleUrl = `${siteUrl}/blog/${encodeURIComponent(post.slug)}`;
    const imageUrl = /^https:\/\//i.test(post.image || "")
      ? post.image
      : undefined;
    const tags = Array.isArray(post.tags) ? post.tags.join(", ") : "";
    const publishedAt = post.publishedAt || post.createdAt;
    return {
      title,
      description,
      content: `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> &gt; <a href="/blog">Blog</a> &gt; ${escapeHtml(post.title)}</nav><article><header><p>${escapeHtml(post.category || "Blog")}${publishedAt ? ` · ${escapeHtml(String(publishedAt).slice(0, 10))}` : ""}</p><h1>${escapeHtml(post.title)}</h1>${post.author ? `<p>By ${escapeHtml(post.author)}</p>` : ""}<p>${escapeHtml(description)}</p>${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.imageAlt || post.title)}" loading="eager" style="max-width:100%;height:auto">` : ""}</header><div>${safeBlogHtml(post.content || "")}</div></article></main>`,
      schema: {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
        headline: post.seoTitle || post.title,
        description,
        ...(imageUrl ? { image: [imageUrl] } : {}),
        ...(publishedAt ? { datePublished: publishedAt } : {}),
        ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
        ...(tags ? { keywords: tags } : {}),
        author: {
          "@type": "Person",
          name: post.author || "Jasa Backlinks Editorial Team",
        },
        publisher: {
          "@type": "Organization",
          name: "Jasa Backlinks (Digital Goal)",
          url: siteUrl,
        },
      },
      isArticle: true,
    };
  }

  const serviceSlug = route.startsWith("/services/")
    ? route.slice("/services/".length)
    : null;
  const service = SERVICE_PAGES_DATA.find(
    (item) =>
      item.slug === serviceSlug ||
      item.id === serviceSlug ||
      item.aliases?.includes(serviceSlug),
  );

  if (service) {
    const title = `${service.name} | Jasa Backlinks`;
    const description = `${service.desc} Starting at $${service.price.toFixed(2)} USD per link with verified ${service.metric} metrics.`;
    const heading = `${service.heroHeadline} ${service.heroHighlight}`;
    const content = `
      <main>
        <nav aria-label="Breadcrumb"><a href="/">Home</a> &gt; <a href="/services">Services</a> &gt; ${escapeHtml(service.name)}</nav>
        <article>
          <header>
            <p>${escapeHtml(service.categoryLabel)}</p>
            <h1>${escapeHtml(heading)}</h1>
            <p>${escapeHtml(service.desc)}</p>
            <p>${escapeHtml(service.metric)} · Starting at $${service.price.toFixed(2)} per ${escapeHtml(service.unitLabel)}</p>
          </header>
          <section>
            <h2>Service features</h2>
            <ul>${service.features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join("")}</ul>
          </section>
          <section>
            <h2>What you receive</h2>
            <ul>${service.deliverables.map((item) => `<li><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.desc)}</p></li>`).join("")}</ul>
          </section>
          <section>
            <h2>Frequently asked questions</h2>
            ${service.faqs.map((faq) => `<article><h3>${escapeHtml(faq.q)}</h3><p>${escapeHtml(faq.a)}</p></article>`).join("")}
          </section>
        </article>
      </main>`;

    return {
      title,
      description,
      content,
      schema: {
        "@context": "https://schema.org",
        "@type": "Service",
        name: service.name,
        description: service.desc,
        url: `${siteUrl}${route}`,
        provider: {
          "@type": "Organization",
          name: "Jasa Backlinks",
          url: siteUrl,
        },
        offers: {
          "@type": "Offer",
          price: service.price,
          priceCurrency: "USD",
        },
      },
    };
  }

  return {
    ...(staticPages[route] || staticPages["/"]),
    content: "",
  };
}

const template = await readFile(
  path.join(outputDirectory, "index.html"),
  "utf8",
);

for (const route of routes) {
  const { title, description, content, schema, isArticle } =
    getRouteContent(route);
  const canonicalUrl = `${siteUrl}${route === "/" ? "" : route}`;
  const metaTags = [
    `<title data-rh="true">${escapeHtml(title)}</title>`,
    `<meta data-rh="true" name="description" content="${escapeHtml(description)}">`,
    `<link data-rh="true" rel="canonical" href="${escapeHtml(canonicalUrl)}">`,
    `<meta data-rh="true" property="og:type" content="${isArticle ? "article" : "website"}">`,
    `<meta data-rh="true" property="og:title" content="${escapeHtml(title)}">`,
    `<meta data-rh="true" property="og:description" content="${escapeHtml(description)}">`,
    `<meta data-rh="true" property="og:url" content="${escapeHtml(canonicalUrl)}">`,
    `<meta data-rh="true" property="og:site_name" content="Jasa Backlinks">`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image">`,
    `<meta data-rh="true" name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta data-rh="true" name="twitter:description" content="${escapeHtml(description)}">`,
    schema
      ? `<script data-rh="true" type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`
      : "",
  ].join("\n    ");

  // FIX: Pehle index.html wale purane title / meta ko saaf karo, warna 2 title ban jate hain
  // aur Google pehla wala Loading wala utha leta hai
  const cleanedTemplate = template
    .replace(/<title[^>]*>.*?<\/title>/gis, "")
    .replace(/<meta[^>]*name=["']description["'][^>]*>/gis, "")
    .replace(/<meta[^>]*property=["']og:[^"']*["'][^>]*>/gis, "")
    .replace(/<meta[^>]*name=["']twitter:[^"']*["'][^>]*>/gis, "")
    .replace(/<link[^>]*rel=["']canonical["'][^>]*>/gis, "")
    .replace(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>.*?<\/script>/gis,
      "",
    );

  const html = cleanedTemplate
    .replace("<head>", `<head>\n    ${metaTags}`)
    .replace(/<div id="root">\s*<\/div>/, `<div id="root">${content}</div>`);
  const outputPath =
    route === "/"
      ? path.join(outputDirectory, "index.html")
      : path.join(outputDirectory, `${route.slice(1)}.html`);

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, html);
  console.log(`Prerendered ${route}`);
}

const sitemapEntries = new Map(
  sitemapUrls.map((url) => [url.href.replace(/\/$/, ""), url.href]),
);
for (const post of blogPosts) {
  const articleUrl = `${siteUrl}/blog/${encodeURIComponent(post.slug)}`;
  sitemapEntries.set(articleUrl, articleUrl);
}
const generatedSitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
  ...sitemapEntries.values(),
]
  .map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`)
  .join("\n")}\n</urlset>\n`;
await writeFile(path.join(outputDirectory, "sitemap.xml"), generatedSitemap);
console.log(`Generated sitemap with ${sitemapEntries.size} URLs`);
