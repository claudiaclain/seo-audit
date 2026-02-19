# 🔍 SEO Audit Tool

A lightweight, production-ready SEO auditing engine that works as both a **CLI tool** and a **REST API**. Audits any URL and produces a scored JSON report with an optional self-contained HTML report.

No headless browser — fast, low-footprint, built on Node.js + Express + Axios + Cheerio.

---

## Features

| Check | Details |
|---|---|
| **Meta title** | Presence, length (10–60 chars) |
| **Meta description** | Presence, length (50–160 chars) |
| **Heading structure** | H1–H6 extraction; flags missing/multiple H1s |
| **Canonical URL** | Presence and validity |
| **Mobile viewport** | `width=device-width` detection |
| **Image alt tags** | Missing `alt` attribute on `<img>` elements |
| **Page load time** | Scored: <1 s = 100, <2 s = 85, <3 s = 65, <5 s = 40, >5 s = 20 |
| **robots.txt** | Checks existence at `origin/robots.txt` |
| **sitemap.xml** | Discovered via robots.txt `Sitemap:` directive or `origin/sitemap.xml` |
| **Broken internal links** | HEAD/GET check on up to 30 internal links |

**Output formats:**
- 📄 JSON report (machine-readable, great for pipelines)
- 🌐 HTML report (self-contained, shareable, scored with colour-coded cards)

---

## Quick Start

```bash
git clone https://github.com/your-org/seo-audit
cd seo-audit
npm install
```

---

## CLI Usage

```bash
# JSON output to stdout
node audit.js https://example.com

# HTML output to stdout
node audit.js https://example.com --html

# Save JSON report to file
node audit.js https://example.com --out=report.json

# Save HTML report to file
node audit.js https://example.com --out=report.html
# or
node audit.js https://example.com --html --out=report.html
```

A score summary is always printed to **stderr** so piped JSON stays clean.

### Example output

```
🔍 Auditing https://example.com …

📊 Overall Score: 74/100 (Good)
────────────────────────────────────────
  title          ██████████ 100
  description    ░░░░░░░░░░ 0
  headings       ██████████ 100
  canonical      ████████░░ 80
  viewport       ██████████ 100
  images         ██████████ 100
  loadTime       █████████░ 85
  robots         ██████████ 100
  sitemap        ██████████ 100
  brokenLinks    ██████████ 100

⚠  Issues:
   • Missing meta description
   • Canonical URL differs from page URL
```

---

## API Server

```bash
npm start
# → http://localhost:3000
```

Set `PORT` env var to change the port.

### Endpoints

#### `GET /health`
```json
{ "status": "ok", "service": "seo-audit", "version": "1.0.0" }
```

#### `POST /audit` → JSON report
```bash
curl -X POST http://localhost:3000/audit \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com"}'
```

Response shape:
```json
{
  "url": "https://example.com/",
  "auditedAt": "2025-01-01T12:00:00.000Z",
  "overall": { "score": 74, "label": "Good" },
  "scores": {
    "title": 100,
    "description": 0,
    "headings": 100,
    ...
  },
  "checks": {
    "title": { "value": "Example Domain", "score": 100, "issues": [], "recommendations": [] },
    "description": { "value": "", "score": 0, "issues": ["Missing meta description"], "recommendations": ["..."] },
    ...
  }
}
```

#### `POST /audit/html` → HTML report
```bash
curl -X POST http://localhost:3000/audit/html \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com"}' \
  -o report.html
```

---

## Scoring

Each check produces a score 0–100. The overall score is a weighted average:

| Check | Weight |
|---|---|
| Meta title | 15% |
| Meta description | 12% |
| Headings | 12% |
| Load time | 13% |
| Viewport | 10% |
| Images | 10% |
| Canonical | 8% |
| robots.txt | 8% |
| Sitemap | 7% |
| Broken links | 5% |

| Overall | Label |
|---|---|
| 90–100 | Excellent |
| 70–89 | Good |
| 50–69 | Needs Work |
| 0–49 | Poor |

---

## Project Structure

```
seo-audit/
├── audit.js          # CLI entry point
├── server.js         # Express API server
├── lib/
│   ├── auditor.js    # Core audit logic
│   └── reporter.js   # HTML report generator
├── package.json
└── README.md
```

---

## Configuration

| Env var | Default | Description |
|---|---|---|
| `PORT` | `3000` | API server port |

Timeouts (hardcoded, edit `lib/auditor.js`):

| Constant | Default | Description |
|---|---|---|
| `HTTP_TIMEOUT` | 15 000 ms | Page fetch timeout |
| `LINK_CHECK_TIMEOUT` | 8 000 ms | Per-link timeout |
| `MAX_LINKS_TO_CHECK` | 30 | Max internal links to validate |

---

## License

ISC
