'use strict';

/**
 * Express API Server
 *
 * POST /audit         { url: "https://..." }  → JSON report
 * POST /audit/html    { url: "https://..." }  → HTML report
 * GET  /health                                → { status: "ok" }
 */

const express = require('express');
const { audit } = require('./lib/auditor');
const { generateHtml } = require('./lib/reporter');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// ─── Middleware ──────────────────────────────────────────────────────────────

function validateUrl(req, res, next) {
  const { url } = req.body;
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid "url" field in request body.' });
  }
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return res.status(400).json({ error: 'URL must use http or https protocol.' });
    }
    req.auditUrl = parsed.href;
  } catch {
    return res.status(400).json({ error: `Invalid URL: ${url}` });
  }
  next();
}

// ─── Routes ──────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'seo-audit', version: '1.0.0' });
});

/**
 * POST /audit
 * Body: { url: "https://example.com" }
 * Returns: JSON SEO audit report
 */
app.post('/audit', validateUrl, async (req, res) => {
  try {
    const report = await audit(req.auditUrl);
    res.json(report);
  } catch (err) {
    console.error('[/audit] Error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

/**
 * POST /audit/html
 * Body: { url: "https://example.com" }
 * Returns: HTML report
 */
app.post('/audit/html', validateUrl, async (req, res) => {
  try {
    const report = await audit(req.auditUrl);
    const html = generateHtml(report);
    res.type('html').send(html);
  } catch (err) {
    console.error('[/audit/html] Error:', err.message);
    res.status(502).json({ error: err.message });
  }
});

// ─── 404 ─────────────────────────────────────────────────────────────────────

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found. Available: POST /audit, POST /audit/html, GET /health' });
});

// ─── Error handler ────────────────────────────────────────────────────────────

app.use((err, _req, res, _next) => {
  console.error('[unhandled]', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🚀 SEO Audit API running on http://localhost:${PORT}`);
  console.log(`   POST /audit       → JSON report`);
  console.log(`   POST /audit/html  → HTML report`);
  console.log(`   GET  /health      → health check\n`);
});

module.exports = app; // for testing
