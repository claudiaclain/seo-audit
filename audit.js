#!/usr/bin/env node
'use strict';

/**
 * CLI entry point
 * Usage: node audit.js <url> [--html] [--out=file]
 *
 * Examples:
 *   node audit.js https://example.com
 *   node audit.js https://example.com --html --out=report.html
 */

const path = require('path');
const fs = require('fs');
const { audit, setInsecure } = require('./lib/auditor');
const { generateHtml } = require('./lib/reporter');

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--'));
const wantsHtml = args.includes('--html');
const insecure = args.includes('--insecure');
const outArg = args.find((a) => a.startsWith('--out='));
const outFile = outArg ? outArg.split('=')[1] : null;

if (insecure) setInsecure(true);

if (!url) {
  console.error('Usage: node audit.js <url> [--html] [--out=file.html|file.json]');
  process.exit(1);
}

(async () => {
  console.error(`\n🔍 Auditing ${url} …\n`);

  let report;
  try {
    report = await audit(url);
  } catch (err) {
    console.error('❌ Audit failed:', err.message);
    process.exit(1);
  }

  // Determine output format
  const useHtml = wantsHtml || (outFile && outFile.endsWith('.html'));

  if (useHtml) {
    const html = generateHtml(report);
    if (outFile) {
      fs.writeFileSync(path.resolve(outFile), html, 'utf8');
      console.error(`✅ HTML report saved → ${outFile}`);
    } else {
      process.stdout.write(html);
    }
  } else {
    const json = JSON.stringify(report, null, 2);
    if (outFile) {
      fs.writeFileSync(path.resolve(outFile), json, 'utf8');
      console.error(`✅ JSON report saved → ${outFile}`);
    } else {
      process.stdout.write(json + '\n');
    }
  }

  // Always print a summary to stderr
  const { overall, checks, scores } = report;
  console.error(`\n📊 Overall Score: ${overall.score}/100 (${overall.label})`);
  console.error('─'.repeat(40));
  for (const [key, score] of Object.entries(scores)) {
    const bar = '█'.repeat(Math.round(score / 10)).padEnd(10, '░');
    console.error(`  ${key.padEnd(14)} ${bar} ${score}`);
  }

  const allIssues = Object.values(checks).flatMap((c) => c.issues || []);
  if (allIssues.length) {
    console.error('\n⚠  Issues:');
    allIssues.forEach((i) => console.error(`   • ${i}`));
  } else {
    console.error('\n✓ No issues found!');
  }
  console.error('');
})();
