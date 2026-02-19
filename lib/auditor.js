'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');
const { URL } = require('url');

/**
 * Core SEO Auditor
 * Fetches a URL, parses it with cheerio, and runs all audit checks.
 */

const HTTP_TIMEOUT = 15000; // 15 s
const LINK_CHECK_TIMEOUT = 8000; // 8 s per link
const MAX_LINKS_TO_CHECK = 30; // cap to keep audits snappy

// Allow disabling SSL verification via env or flag (set before calling audit())
let _insecure = process.env.AUDIT_INSECURE === 'true';
function setInsecure(val) { _insecure = val; }

// ─── Helpers ────────────────────────────────────────────────────────────────

function makeAxios(extra = {}) {
  const agentOpts = _insecure ? { httpsAgent: new https.Agent({ rejectUnauthorized: false }) } : {};
  return axios.create({
    timeout: HTTP_TIMEOUT,
    maxRedirects: 5,
    headers: {
      'User-Agent':
        'SEO-Audit-Bot/1.0 (+https://github.com/your-org/seo-audit)',
      Accept: 'text/html,application/xhtml+xml,*/*',
    },
    ...agentOpts,
    ...extra,
  });
}

function resolveUrl(base, href) {
  try {
    return new URL(href, base).href;
  } catch {
    return null;
  }
}

function isInternalLink(base, href) {
  try {
    const origin = new URL(base).origin;
    const target = new URL(href, base).origin;
    return origin === target;
  } catch {
    return false;
  }
}

function scoreLabel(score) {
  if (score >= 90) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 50) return 'Needs Work';
  return 'Poor';
}

// ─── Individual checks ──────────────────────────────────────────────────────

function checkTitle($) {
  const title = $('title').first().text().trim();
  const result = { value: title, score: 0, issues: [], recommendations: [] };

  if (!title) {
    result.issues.push('Missing <title> tag');
    result.recommendations.push('Add a descriptive <title> tag (50–60 chars).');
  } else if (title.length < 10) {
    result.score = 40;
    result.issues.push('Title too short (<10 chars)');
    result.recommendations.push('Expand your title to 50–60 characters.');
  } else if (title.length > 60) {
    result.score = 70;
    result.issues.push('Title too long (>60 chars) — may be truncated in SERPs');
    result.recommendations.push('Shorten your title to under 60 characters.');
  } else {
    result.score = 100;
  }

  return result;
}

function checkDescription($) {
  const desc =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[name="Description"]').attr('content')?.trim() ||
    '';
  const result = { value: desc, score: 0, issues: [], recommendations: [] };

  if (!desc) {
    result.issues.push('Missing meta description');
    result.recommendations.push(
      'Add <meta name="description" content="..."> (120–160 chars).'
    );
  } else if (desc.length < 50) {
    result.score = 50;
    result.issues.push('Meta description too short (<50 chars)');
    result.recommendations.push('Expand meta description to 120–160 characters.');
  } else if (desc.length > 160) {
    result.score = 70;
    result.issues.push('Meta description too long (>160 chars) — may be cut off');
    result.recommendations.push('Shorten meta description to under 160 characters.');
  } else {
    result.score = 100;
  }

  return result;
}

function checkHeadings($) {
  const result = { structure: {}, score: 0, issues: [], recommendations: [] };

  for (let i = 1; i <= 6; i++) {
    const els = $(`h${i}`);
    result.structure[`h${i}`] = els
      .map((_, el) => $(el).text().trim())
      .get();
  }

  const h1s = result.structure.h1;

  if (h1s.length === 0) {
    result.issues.push('Missing H1 tag');
    result.recommendations.push('Add exactly one <h1> tag describing the page topic.');
  } else if (h1s.length > 1) {
    result.score = 60;
    result.issues.push(`Multiple H1 tags found (${h1s.length}) — use only one`);
    result.recommendations.push('Reduce to a single <h1> tag per page.');
  } else {
    result.score = 100;
  }

  return result;
}

function checkCanonical($, pageUrl) {
  const canonical = $('link[rel="canonical"]').attr('href')?.trim() || '';
  const result = { value: canonical, score: 0, issues: [], recommendations: [] };

  if (!canonical) {
    result.issues.push('No canonical URL found');
    result.recommendations.push(
      'Add <link rel="canonical" href="..."> to prevent duplicate content issues.'
    );
  } else {
    try {
      const canon = new URL(canonical, pageUrl).href;
      result.resolved = canon;
      result.score = 100;
      if (canon !== pageUrl) {
        result.score = 80;
        result.issues.push('Canonical URL differs from page URL');
        result.recommendations.push(
          'Verify the canonical URL is intentional and points to the preferred version.'
        );
      }
    } catch {
      result.score = 40;
      result.issues.push('Canonical URL is malformed');
      result.recommendations.push('Fix the canonical URL to be a valid absolute URL.');
    }
  }

  return result;
}

function checkViewport($) {
  const viewport = $('meta[name="viewport"]').attr('content')?.trim() || '';
  const result = { value: viewport, score: 0, issues: [], recommendations: [] };

  if (!viewport) {
    result.issues.push('Missing viewport meta tag');
    result.recommendations.push(
      'Add <meta name="viewport" content="width=device-width, initial-scale=1"> for mobile friendliness.'
    );
  } else if (!viewport.includes('width=device-width')) {
    result.score = 60;
    result.issues.push('Viewport does not include "width=device-width"');
    result.recommendations.push(
      'Set viewport to: width=device-width, initial-scale=1'
    );
  } else {
    result.score = 100;
  }

  return result;
}

function checkImages($) {
  const images = [];
  const missing = [];

  $('img').each((_, el) => {
    const src = $(el).attr('src') || '';
    const alt = $(el).attr('alt');
    const entry = { src, alt: alt ?? null, hasSrc: !!src };
    images.push(entry);
    if (alt === undefined || alt === null) missing.push(src || '(no src)');
  });

  const result = {
    total: images.length,
    missingAlt: missing.length,
    missingAltSources: missing.slice(0, 10),
    score: 0,
    issues: [],
    recommendations: [],
  };

  if (images.length === 0) {
    result.score = 100; // no images = no problem
  } else if (missing.length === 0) {
    result.score = 100;
  } else {
    const pct = ((images.length - missing.length) / images.length) * 100;
    result.score = Math.round(pct);
    result.issues.push(
      `${missing.length} of ${images.length} image(s) are missing alt attributes`
    );
    result.recommendations.push(
      'Add descriptive alt text to all <img> tags for accessibility and image SEO.'
    );
  }

  return result;
}

async function checkRobotsTxt(baseUrl) {
  const result = {
    url: '',
    found: false,
    score: 0,
    content: '',
    issues: [],
    recommendations: [],
  };

  try {
    const origin = new URL(baseUrl).origin;
    result.url = `${origin}/robots.txt`;
    const http = makeAxios();
    const resp = await http.get(result.url);
    result.found = resp.status === 200;
    result.content = String(resp.data).slice(0, 2000); // first 2 KB
    result.score = 100;
  } catch (err) {
    result.issues.push('robots.txt not found or inaccessible');
    result.recommendations.push(
      'Create a /robots.txt file to control crawler access and list your sitemap.'
    );
  }

  return result;
}

async function checkSitemap(baseUrl, robotsContent) {
  const result = {
    url: '',
    found: false,
    score: 0,
    issues: [],
    recommendations: [],
  };

  // Try to discover sitemap URL from robots.txt first
  let sitemapUrl = null;
  if (robotsContent) {
    const match = robotsContent.match(/^Sitemap:\s*(.+)$/im);
    if (match) sitemapUrl = match[1].trim();
  }

  if (!sitemapUrl) {
    const origin = new URL(baseUrl).origin;
    sitemapUrl = `${origin}/sitemap.xml`;
  }

  result.url = sitemapUrl;

  try {
    const http = makeAxios();
    const resp = await http.get(sitemapUrl);
    result.found = resp.status === 200;
    result.score = 100;
  } catch {
    result.issues.push('sitemap.xml not found or inaccessible');
    result.recommendations.push(
      'Create and submit an XML sitemap to help search engines discover your pages.'
    );
  }

  return result;
}

async function checkBrokenLinks($, pageUrl) {
  const result = {
    total: 0,
    checked: 0,
    broken: [],
    score: 100,
    issues: [],
    recommendations: [],
  };

  // Collect unique internal hrefs
  const hrefs = new Set();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:'))
      return;
    const resolved = resolveUrl(pageUrl, href);
    if (resolved && isInternalLink(pageUrl, resolved)) {
      hrefs.add(resolved);
    }
  });

  const links = [...hrefs].slice(0, MAX_LINKS_TO_CHECK);
  result.total = hrefs.size;
  result.checked = links.length;

  const http = makeAxios({ timeout: LINK_CHECK_TIMEOUT });

  const checks = links.map(async (url) => {
    try {
      const resp = await http.head(url);
      if (resp.status >= 400) return { url, status: resp.status };
      // HEAD might 405, fall back to GET
      return null;
    } catch (err) {
      if (err.response) {
        const status = err.response.status;
        if (status >= 400) return { url, status };
      }
      // Network errors: try GET fallback for HEAD-disallowed servers
      try {
        const resp2 = await http.get(url, { maxRedirects: 3 });
        if (resp2.status >= 400) return { url, status: resp2.status };
        return null;
      } catch (err2) {
        const status = err2.response?.status || 0;
        return { url, status };
      }
    }
  });

  const outcomes = await Promise.all(checks);
  result.broken = outcomes.filter(Boolean);

  if (result.broken.length > 0) {
    const pct =
      ((result.checked - result.broken.length) / result.checked) * 100;
    result.score = Math.max(0, Math.round(pct));
    result.issues.push(
      `${result.broken.length} broken internal link(s) found`
    );
    result.recommendations.push(
      'Fix or remove broken links to prevent poor user experience and crawl waste.'
    );
  }

  return result;
}

// ─── Main audit function ─────────────────────────────────────────────────────

async function audit(url) {
  const normalised = url.startsWith('http') ? url : `https://${url}`;
  const http = makeAxios();

  // ── Fetch page ──
  const fetchStart = Date.now();
  let response;
  try {
    response = await http.get(normalised);
  } catch (err) {
    throw new Error(
      `Failed to fetch ${normalised}: ${err.message}`
    );
  }
  const loadTimeMs = Date.now() - fetchStart;
  const finalUrl = response.request?.res?.responseUrl || normalised;

  const $ = cheerio.load(response.data);

  // ── Run all checks (parallelise where possible) ──
  const [robots, images] = await Promise.all([
    checkRobotsTxt(finalUrl),
    Promise.resolve(checkImages($)),
  ]);

  const [sitemap, brokenLinks] = await Promise.all([
    checkSitemap(finalUrl, robots.content),
    checkBrokenLinks($, finalUrl),
  ]);

  const title = checkTitle($);
  const description = checkDescription($);
  const headings = checkHeadings($);
  const canonical = checkCanonical($, finalUrl);
  const viewport = checkViewport($);

  // ── Load time score ──
  const loadTimeScore =
    loadTimeMs < 1000
      ? 100
      : loadTimeMs < 2000
      ? 85
      : loadTimeMs < 3000
      ? 65
      : loadTimeMs < 5000
      ? 40
      : 20;

  const loadTime = {
    ms: loadTimeMs,
    score: loadTimeScore,
    issues: loadTimeMs >= 3000 ? ['Page load time is slow (>3 s)'] : [],
    recommendations:
      loadTimeMs >= 3000
        ? ['Optimise server response time, enable caching, compress assets.']
        : [],
  };

  // ── robots.txt score (binary) ──
  robots.score = robots.found ? 100 : 0;

  // ── Overall score (weighted average) ──
  const weights = {
    title: 15,
    description: 12,
    headings: 12,
    canonical: 8,
    viewport: 10,
    images: 10,
    loadTime: 13,
    robots: 8,
    sitemap: 7,
    brokenLinks: 5,
  };

  const scores = {
    title: title.score,
    description: description.score,
    headings: headings.score,
    canonical: canonical.score,
    viewport: viewport.score,
    images: images.score,
    loadTime: loadTime.score,
    robots: robots.score,
    sitemap: sitemap.found ? 100 : 0,
    brokenLinks: brokenLinks.score,
  };

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const overall = Math.round(
    Object.entries(weights).reduce(
      (sum, [key, w]) => sum + scores[key] * w,
      0
    ) / totalWeight
  );

  return {
    url: finalUrl,
    auditedAt: new Date().toISOString(),
    overall: { score: overall, label: scoreLabel(overall) },
    checks: {
      title,
      description,
      headings,
      canonical,
      viewport,
      images,
      loadTime,
      robots,
      sitemap,
      brokenLinks,
    },
    scores,
  };
}

module.exports = { audit, setInsecure };
