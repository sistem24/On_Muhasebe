#!/usr/bin/env node
// SaaS tipografi denetimi — bağımlılıksız (Node ≥18).
// Kullanım:
//   node tipografi-denetim.mjs [klasör=src] [--json] [--strict] [--css-strict] [--token-file <desen>] [--max <n>] [--ignore <desen,desen>] [--top <n>]
// --strict : ihlal (keyfi boyut, keyfi renk, ham palet, inline tipografi stili) varsa 1 ile çıkar
// --max n  : --strict ile birlikte; ihlal sayısı n'i aşmadıkça geçer (kademeli geçiş için tavan)
// --ignore : yol içinde geçen alt dizeler (virgülle). Örn: --ignore "rapor/,emails/,.test."
// İstisna  : satıra ya da üstteki 2 satıra "tipografi-istisna: <gerekçe>" yorumu yazılırsa o eşleşme sayılmaz.
//
// Tailwind olmayan (düz CSS) projeler:
// --css-strict          : --strict'i de açar. CSS/SCSS içinde şunlar İHLAL sayılır (Tailwind kuralları aynen sürer):
//                         sabit font-size (px/rem/em; clamp() içindekiler dahil), line-height: Npx, sabit hex renk.
//                         Token tanımları hariçtir: `:root`, `html`, `:host` ve `@theme` bloklarındaki `--ad: değer;`
//                         bildirimleri. Bu bloklardaki sıradan özellikler (ör. `:root { font-size: 14px }`) yine sayılır;
//                         `var(--x, #fff)` gibi geri dönüş değerleri de sayılır.
// --token-file <desen>  : yolunda bu alt dizelerden biri geçen CSS dosyaları (virgülle) tümüyle token dosyasıdır ve
//                         CSS kurallarından muaftır. Örn: --token-file "styles/tokens.css"

import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const kok =
  args.find((a, i) => !a.startsWith("--") && !["--max", "--ignore", "--top", "--token-file"].includes(args[i - 1])) ??
  "src";
const JSON_CIKTI = flag("--json");
const CSS_STRICT = flag("--css-strict");
const STRICT = flag("--strict") || CSS_STRICT;
const TOKEN_DOSYA = opt("--token-file", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX = Number(opt("--max", "0"));
const TOP = Number(opt("--top", "15"));
const IGNORE = opt("--ignore", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const UZANTI = new Set([
  ".tsx",
  ".jsx",
  ".ts",
  ".js",
  ".mjs",
  ".html",
  ".vue",
  ".svelte",
  ".astro",
  ".mdx",
  ".css",
  ".scss",
]);
const ATLA = new Set([
  "node_modules",
  ".next",
  "dist",
  "build",
  "out",
  ".git",
  "coverage",
  ".turbo",
  "playwright-report",
  "test-results",
]);

function* dosyalar(d) {
  for (const ad of readdirSync(d)) {
    if (ATLA.has(ad)) continue;
    const p = join(d, ad);
    const s = statSync(p);
    if (s.isDirectory()) yield* dosyalar(p);
    else if (UZANTI.has(extname(ad))) yield p;
  }
}

const PALET =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const KURAL = {
  keyfiBoyut: { re: /(?<![\w-])text-\[(\d+(?:\.\d+)?)(px|rem|em)\]/g, ihlal: true, ad: "Keyfi font boyutu text-[Npx]" },
  hazirBoyut: {
    re: /(?<![\w-])text-(xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/g,
    ihlal: false,
    ad: "Tailwind hazır boyutu (rolsüz)",
  },
  keyfiRenk: {
    re: /(?<![\w-])(?:text|bg|border|fill|stroke|ring|outline|decoration)-\[(#[0-9a-fA-F]{3,8}|rgba?\([^\]]*\)|hsla?\([^\]]*\)|oklch\([^\]]*\))\]/g,
    ihlal: true,
    ad: "Keyfi renk [#hex]",
  },
  hamPalet: {
    re: new RegExp(
      `(?<![\\w-])(?:text|bg|border|fill|stroke|ring|outline|decoration)-(?:${PALET})-(?:50|[1-9]00|950)(?:/\\d+)?(?![\\w-])`,
      "g",
    ),
    ihlal: true,
    ad: "Ham palet rengi (text-gray-500)",
  },
  agirlik: {
    re: /(?<![\w-])font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[\d+\])(?![\w-])/g,
    ihlal: false,
    ad: "Font ağırlığı sınıfı",
  },
  keyfiLeading: { re: /(?<![\w-])leading-\[[^\]]+\]/g, ihlal: false, ad: "Keyfi satır yüksekliği leading-[..]" },
  keyfiTracking: { re: /(?<![\w-])tracking-\[[^\]]+\]/g, ihlal: false, ad: "Keyfi harf aralığı tracking-[..]" },
  inlineStil: {
    re: /style=\{\{[^}]*\b(fontSize|fontWeight|lineHeight|letterSpacing|color)\s*:/g,
    ihlal: true,
    ad: "Inline tipografi stili style={{fontSize..}}",
  },
  cssPx: { re: /(?<![\w-])font-size\s*:\s*\d+(?:\.\d+)?px/g, ihlal: false, ad: "CSS içinde sabit font-size:Npx" },
};
// --css-strict: CSS dosyalarında cssPx yerine aşağıdaki kurallar çalışır (css: true → yalnız CSS/SCSS).
if (CSS_STRICT) {
  delete KURAL.cssPx;
  Object.assign(KURAL, {
    cssBoyut: {
      re: /(?<![\w-])font-size\s*:\s*([^;}]*\d(?:px|rem|em)\b[^;}]*)/g,
      ihlal: true,
      css: true,
      ad: "CSS sabit font-size (rol token'ı yerine)",
    },
    cssSatir: {
      re: /(?<![\w-])line-height\s*:\s*(\d+(?:\.\d+)?px)/g,
      ihlal: true,
      css: true,
      ad: "CSS sabit line-height: Npx",
    },
    cssHex: {
      re: /#[0-9a-fA-F]{3,8}(?![\w-])/g,
      ihlal: true,
      css: true,
      ad: "CSS sabit hex renk (renk token'ı yerine)",
    },
    cssAgirlik: {
      re: /(?<![\w-])font-weight\s*:\s*\d{3}/g,
      ihlal: false,
      css: true,
      ad: "CSS font-weight (önerilen: 400/500/600)",
    },
  });
}
const CSS_KURAL = (k) => k === "cssPx" || KURAL[k].css === true;
// Token kapsamı: bu seçicilerin bloklarındaki `--ad: değer` bildirimleri token tanımıdır.
const TOKEN_SECICI = /(^|,)\s*(:root|html|:host|@theme)\b[^,]*$/;
/** CSS yorumlarını ofset ve satır numarası korunarak boşlukla siler (yorumdaki değerler sayılmasın). */
const yorumsuz = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
/** Yorumsuz CSS metninde token tanımı olan [baş, son) aralıkları. */
function tokenAraliklari(temiz) {
  const araliklar = [];
  // En içteki bloklar: seçici { gövde }. @media içindeki kurallar da en içte olduğundan yakalanır.
  for (const b of temiz.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    if (!TOKEN_SECICI.test(b[1].trim().replace(/\s+/g, " "))) continue;
    const govdeBas = b.index + b[1].length + 1;
    for (const d of b[2].matchAll(/--[\w-]+\s*:[^;]*;?/g))
      araliklar.push([govdeBas + d.index, govdeBas + d.index + d[0].length]);
  }
  return araliklar;
}
const icinde = (araliklar, i) => araliklar.some(([a, b]) => i >= a && i < b);

const sayac = Object.fromEntries(Object.keys(KURAL).map((k) => [k, new Map()]));
const dosyaIhlal = new Map();
const baslik = {}; // h1..h6 -> Map(kombinasyon -> adet)
const TIPO_SINIF = /^(text-|font-|leading-|tracking-|uppercase$|lowercase$|capitalize$)/;
let dosyaSay = 0;

for (const p of dosyalar(kok)) {
  const rel = relative(process.cwd(), p).replaceAll("\\", "/");
  if (IGNORE.some((g) => rel.includes(g))) continue;
  dosyaSay++;
  const src = readFileSync(p, "utf8");
  const css = /\.(css|scss)$/.test(p);
  const satirlar = src.split("\n");
  // Bilinçli istisna: eşleşmenin bulunduğu satırda ya da üstteki 2 satırda "tipografi-istisna" yorumu varsa sayılmaz.
  const istisna = (ofset) => {
    const i = src.slice(0, ofset).split("\n").length - 1;
    return satirlar.slice(Math.max(0, i - 2), i + 1).some((s) => s.includes("tipografi-istisna"));
  };
  const tokenDosyasi = css && TOKEN_DOSYA.some((g) => rel.includes(g));
  const cssStrict = css && CSS_STRICT;
  const metin = cssStrict ? yorumsuz(src) : src;
  const muaf = cssStrict ? tokenAraliklari(metin) : [];
  for (const [k, { re, ihlal }] of Object.entries(KURAL)) {
    if (css !== CSS_KURAL(k)) continue; // CSS dosyasında yalnız CSS kuralları; diğer dosyalarda CSS kuralları yok
    if (tokenDosyasi && KURAL[k].css) continue;
    for (const m of metin.matchAll(re)) {
      if (istisna(m.index) || icinde(muaf, m.index)) continue;
      const anahtar = k === "inlineStil" ? m[1] : KURAL[k].css ? (m[1] ?? m[0]).trim().toLowerCase() : m[0];
      sayac[k].set(anahtar, (sayac[k].get(anahtar) ?? 0) + 1);
      if (ihlal) dosyaIhlal.set(rel, (dosyaIhlal.get(rel) ?? 0) + 1);
    }
  }
  if (!css) {
    for (const m of src.matchAll(/<(h[1-6])\b([^>]*)>/g)) {
      const cn = m[2].match(/className=(?:"([^"]*)"|\{`([^`]*)`\}|\{"([^"]*)"\})/);
      const siniflar =
        (cn ? (cn[1] ?? cn[2] ?? cn[3]) : "")
          .split(/\s+/)
          .filter(
            (c) =>
              TIPO_SINIF.test(c) &&
              !/^text-(left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/.test(c),
          )
          .sort()
          .join(" ") || "(tipografi sınıfı yok)";
      (baslik[m[1]] ??= new Map()).set(siniflar, (baslik[m[1]].get(siniflar) ?? 0) + 1);
    }
  }
}

const sirala = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]);
const toplam = (map) => [...map.values()].reduce((a, b) => a + b, 0);
const ihlalToplam = Object.entries(KURAL)
  .filter(([, v]) => v.ihlal)
  .reduce((a, [k]) => a + toplam(sayac[k]), 0);

const rapor = {
  kok,
  dosya: dosyaSay,
  ihlal: ihlalToplam,
  kurallar: Object.fromEntries(
    Object.entries(KURAL).map(([k, v]) => [
      k,
      {
        ad: v.ihlal ? `${v.ad} [İHLAL]` : v.ad,
        toplam: toplam(sayac[k]),
        farkli: sayac[k].size,
        dagilim: Object.fromEntries(sirala(sayac[k])),
      },
    ]),
  ),
  basliklar: Object.fromEntries(
    Object.entries(baslik)
      .sort()
      .map(([h, m]) => [
        h,
        { toplam: toplam(m), farkliGorunum: m.size, kombinasyonlar: Object.fromEntries(sirala(m).slice(0, TOP)) },
      ]),
  ),
  enCokIhlalliDosyalar: Object.fromEntries(sirala(dosyaIhlal).slice(0, TOP)),
};

if (JSON_CIKTI) {
  console.log(JSON.stringify(rapor, null, 2));
} else {
  const s = (t) => console.log(t);
  s(`\nTipografi denetimi — ${kok} (${dosyaSay} dosya)\n${"=".repeat(60)}`);
  for (const [, v] of Object.entries(rapor.kurallar)) {
    if (!v.toplam) continue;
    s(`\n${v.ad}: ${v.toplam} kullanım, ${v.farkli} farklı değer`);
    for (const [d, n] of Object.entries(v.dagilim).slice(0, 12)) s(`  ${String(n).padStart(6)}  ${d}`);
    if (v.farkli > 12) s(`  … +${v.farkli - 12} değer daha`);
  }
  s(`\nBaşlık etiketleri — seviye başına farklı görünüm sayısı (ideal: 1–2)`);
  for (const [h, v] of Object.entries(rapor.basliklar)) {
    s(`\n  ${h}: ${v.toplam} adet, ${v.farkliGorunum} farklı görünüm`);
    for (const [c, n] of Object.entries(v.kombinasyonlar).slice(0, 6)) s(`    ${String(n).padStart(5)}  ${c}`);
  }
  if (Object.keys(rapor.enCokIhlalliDosyalar).length) {
    s(`\nEn çok ihlal içeren dosyalar`);
    for (const [f, n] of Object.entries(rapor.enCokIhlalliDosyalar)) s(`  ${String(n).padStart(5)}  ${f}`);
  }
  s(`\nToplam ihlal: ${ihlalToplam}${STRICT ? ` (tavan: ${MAX})` : ""}\n`);
}

if (STRICT && ihlalToplam > MAX) {
  if (!JSON_CIKTI) console.error(`Başarısız: ${ihlalToplam} ihlal > ${MAX} tavan.`);
  process.exit(1);
}
