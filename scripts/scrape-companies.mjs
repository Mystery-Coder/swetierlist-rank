// Refresh data/companies.json with the current Top 250 from swetierlist.com.
// No dependencies: uses global fetch (Node >= 18). Run via `npm run scrape`.
// Safety: refuses to write if fewer than 250 unique companies are parsed.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const BASE = "https://swetierlist.com";
const PAGES = ["", "page/2", "page/3", "page/4"];
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "companies.json");

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };

function clean(htmlFragment) {
  return htmlFragment
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?[\w]+);/g, (m, name) => ENTITIES[name] ?? m)
    .replace(/\uFFFD/g, "—")
    .trim();
}

function cell(row, cls) {
  const m = row.match(new RegExp(`class="${cls}[^"]*">(.*?)</td>`, "s"));
  return m ? clean(m[1]) : "";
}

async function fetchPage(path) {
  const res = await fetch(`${BASE}/${path}`, {
    headers: { "User-Agent": "Mozilla/5.0 (swe-tier-rank scraper)" },
  });
  if (!res.ok) throw new Error(`GET ${BASE}/${path} -> ${res.status}`);
  return res.text();
}

function parseRows(html) {
  const rows = [];
  for (const tr of html.matchAll(/<tr>(.*?)<\/tr>/gs)) {
    const row = tr[1];
    const rank = row.match(/class="r">(\d+)<\/span>/);
    const slug = row.match(/href="\/company\/([^"]+)"/);
    if (!rank || !slug) continue;
    const tier = row.match(/tier t-([A-Z])/)?.[1] ?? "";
    const name = row.match(/class="name"[^>]*><span>(.*?)<\/span>/s)?.[1] ?? "";
    const logo = row.match(/src="(\/logos\/[^"]+\.webp)"/)?.[1] ?? "";
    rows.push({
      rank: Number(rank[1]),
      tier,
      slug: slug[1],
      name: clean(name),
      logo: logo ? `${BASE}${logo}` : "",
      sector: cell(row, "sec"),
      stage: cell(row, "stg"),
      based: cell(row, "hq") || "—",
      valuation: cell(row, "val r") || "—",
    });
  }
  return rows;
}

async function main() {
  const all = [];
  for (const p of PAGES) {
    const rows = parseRows(await fetchPage(p));
    console.log(`${p || "page/1"}: parsed ${rows.length} rows`);
    all.push(...rows);
  }

  // Dedupe by slug (the site sometimes lists variants), keep best rank.
  const bySlug = new Map();
  for (const r of all.sort((a, b) => a.rank - b.rank)) {
    if (r.slug && !bySlug.has(r.slug)) bySlug.set(r.slug, r);
  }
  const top250 = [...bySlug.values()].sort((a, b) => a.rank - b.rank).slice(0, 250);
  top250.forEach((r, i) => {
    r.rank = i + 1; // contiguous Top 250 unique
  });

  if (top250.length < 250) {
    console.error(`Safety check failed: only ${top250.length} unique companies parsed. Not writing.`);
    process.exit(1);
  }

  const json = `${JSON.stringify(top250, null, 1)}\n`;
  let prev = "";
  try {
    prev = await readFile(OUT, "utf8");
  } catch {}
  if (prev === json) {
    console.log("No changes to data/companies.json.");
    return;
  }
  await writeFile(OUT, json, "utf8");
  console.log(`Updated data/companies.json (${top250.length} companies). #1 ${top250[0].name}, #250 ${top250[249].name}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
