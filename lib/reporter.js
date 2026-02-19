'use strict';

/**
 * HTML Report Generator
 * Takes a JSON audit result and returns a self-contained HTML string.
 */

function colorForScore(score) {
  if (score >= 90) return '#22c55e'; // green
  if (score >= 70) return '#f59e0b'; // amber
  if (score >= 50) return '#f97316'; // orange
  return '#ef4444'; // red
}

function badge(score) {
  const color = colorForScore(score);
  return `<span class="badge" style="background:${color}">${score}</span>`;
}

function issueList(issues, recommendations) {
  if (!issues.length && !recommendations.length) {
    return '<p class="ok">✓ No issues found</p>';
  }
  let html = '';
  for (const issue of issues) {
    html += `<li class="issue">⚠ ${escHtml(issue)}</li>`;
  }
  for (const rec of recommendations) {
    html += `<li class="rec">💡 ${escHtml(rec)}</li>`;
  }
  return `<ul>${html}</ul>`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function progressBar(score) {
  const color = colorForScore(score);
  return `
    <div class="bar-bg">
      <div class="bar-fill" style="width:${score}%;background:${color}"></div>
    </div>`;
}

function checkRow(label, check, scoreKey, report) {
  const score = report.scores[scoreKey];
  const color = colorForScore(score);
  return `
    <div class="check-card">
      <div class="check-header">
        <span class="check-label">${escHtml(label)}</span>
        ${badge(score)}
      </div>
      ${progressBar(score)}
      <div class="check-body">
        ${issueList(check.issues || [], check.recommendations || [])}
        ${check.value !== undefined ? `<p class="value">Value: <code>${escHtml(check.value)}</code></p>` : ''}
        ${check.ms !== undefined ? `<p class="value">Load time: <strong>${check.ms} ms</strong></p>` : ''}
        ${check.total !== undefined && check.missingAlt !== undefined
          ? `<p class="value">Images: ${check.total} total, ${check.missingAlt} missing alt</p>`
          : ''}
        ${check.total !== undefined && check.checked !== undefined && check.broken !== undefined
          ? `<p class="value">Links: ${check.total} internal found, ${check.checked} checked, ${check.broken.length} broken</p>` +
            (check.broken.length
              ? `<ul class="broken-list">${check.broken.map(b => `<li><code>${escHtml(b.url)}</code> → HTTP ${b.status}</li>`).join('')}</ul>`
              : '')
          : ''}
        ${check.structure !== undefined
          ? Object.entries(check.structure)
              .filter(([, v]) => v.length)
              .map(([tag, vals]) => `<p class="value"><strong>${tag.toUpperCase()}:</strong> ${vals.slice(0, 3).map(t => `<em>${escHtml(t)}</em>`).join(', ')}${vals.length > 3 ? ` + ${vals.length - 3} more` : ''}</p>`)
              .join('')
          : ''}
        ${check.url !== undefined && check.found !== undefined
          ? `<p class="value"><code>${escHtml(check.url)}</code> — ${check.found ? '✓ Found' : '✗ Not found'}</p>`
          : ''}
      </div>
    </div>`;
}

function generateHtml(report) {
  const { url, auditedAt, overall, checks, scores } = report;
  const overallColor = colorForScore(overall.score);

  const checkRows = [
    ['Meta Title', checks.title, 'title'],
    ['Meta Description', checks.description, 'description'],
    ['Heading Structure (H1–H6)', checks.headings, 'headings'],
    ['Canonical URL', checks.canonical, 'canonical'],
    ['Mobile Viewport', checks.viewport, 'viewport'],
    ['Image Alt Tags', checks.images, 'images'],
    ['Page Load Time', checks.loadTime, 'loadTime'],
    ['robots.txt', checks.robots, 'robots'],
    ['Sitemap', checks.sitemap, 'sitemap'],
    ['Internal Links (Broken)', checks.brokenLinks, 'brokenLinks'],
  ]
    .map(([label, check, key]) => checkRow(label, check, key, report))
    .join('');

  const allIssues = Object.values(checks).flatMap(c => c.issues || []);
  const allRecs = Object.values(checks).flatMap(c => c.recommendations || []);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SEO Audit: ${escHtml(url)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; color: #1e293b; }
    header { background: #0f172a; color: #fff; padding: 2rem; }
    header h1 { font-size: 1.6rem; }
    header p.subtitle { color: #94a3b8; font-size: 0.9rem; margin-top: 0.3rem; }
    .container { max-width: 900px; margin: 2rem auto; padding: 0 1rem; }
    .score-hero { background: #fff; border-radius: 1rem; padding: 2rem; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,.1); margin-bottom: 2rem; }
    .score-circle { display: inline-flex; align-items: center; justify-content: center; width: 120px; height: 120px; border-radius: 50%; font-size: 2.6rem; font-weight: 700; color: #fff; background: ${overallColor}; margin-bottom: 1rem; }
    .score-label { font-size: 1.3rem; font-weight: 600; color: ${overallColor}; }
    .score-url { font-size: 0.85rem; color: #64748b; margin-top: 0.3rem; word-break: break-all; }
    .score-url a { color: #3b82f6; }
    .score-time { font-size: 0.8rem; color: #94a3b8; margin-top: 0.25rem; }
    section h2 { font-size: 1.15rem; margin-bottom: 1rem; color: #334155; }
    .checks-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    @media (max-width: 600px) { .checks-grid { grid-template-columns: 1fr; } }
    .check-card { background: #fff; border-radius: 0.75rem; padding: 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .check-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
    .check-label { font-weight: 600; font-size: 0.9rem; }
    .badge { display: inline-block; color: #fff; font-weight: 700; font-size: 0.85rem; padding: 0.15rem 0.5rem; border-radius: 999px; }
    .bar-bg { background: #e2e8f0; border-radius: 999px; height: 6px; margin-bottom: 0.75rem; }
    .bar-fill { height: 100%; border-radius: 999px; transition: width 0.4s; }
    .check-body { font-size: 0.85rem; }
    .ok { color: #22c55e; }
    ul { padding-left: 0; list-style: none; }
    li.issue { color: #ef4444; margin-bottom: 0.25rem; }
    li.rec { color: #f59e0b; margin-bottom: 0.25rem; }
    .value { color: #475569; margin-top: 0.4rem; }
    .value code { background: #f1f5f9; padding: 0.1rem 0.3rem; border-radius: 4px; font-size: 0.8rem; word-break: break-all; }
    .broken-list { margin-top: 0.35rem; }
    .broken-list li { color: #ef4444; font-size: 0.78rem; margin-bottom: 0.2rem; }
    .summary { background: #fff; border-radius: 0.75rem; padding: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,.08); margin-bottom: 2rem; }
    .summary ul { padding-left: 1rem; list-style: disc; }
    .summary li { margin-bottom: 0.35rem; font-size: 0.9rem; }
    .no-issues { color: #22c55e; font-size: 0.95rem; }
    footer { text-align: center; color: #94a3b8; font-size: 0.8rem; padding: 2rem; }
  </style>
</head>
<body>
<header>
  <h1>🔍 SEO Audit Report</h1>
  <p class="subtitle">Generated by SEO Audit Tool</p>
</header>

<div class="container">
  <!-- Hero score -->
  <div class="score-hero">
    <div class="score-circle">${overall.score}</div>
    <div class="score-label">${escHtml(overall.label)}</div>
    <div class="score-url"><a href="${escHtml(url)}" target="_blank" rel="noopener">${escHtml(url)}</a></div>
    <div class="score-time">Audited: ${new Date(auditedAt).toLocaleString()}</div>
  </div>

  <!-- Summary issues -->
  <div class="summary">
    <h2>📋 Summary</h2>
    ${allIssues.length === 0
      ? '<p class="no-issues">✓ No critical issues found!</p>'
      : `<ul>${allIssues.map(i => `<li class="issue">⚠ ${escHtml(i)}</li>`).join('')}</ul>`}
    ${allRecs.length
      ? `<h2 style="margin-top:1rem">💡 Recommendations</h2><ul>${allRecs.map(r => `<li>${escHtml(r)}</li>`).join('')}</ul>`
      : ''}
  </div>

  <!-- Check cards -->
  <section>
    <h2>🔎 Detailed Checks</h2>
    <div class="checks-grid">
      ${checkRows}
    </div>
  </section>
</div>

<footer>SEO Audit Tool — <a href="https://github.com/your-org/seo-audit">github.com/your-org/seo-audit</a></footer>
</body>
</html>`;
}

module.exports = { generateHtml };
