// Automated quality gate: accessibility (axe-core, WCAG 2.2 AA) and
// security policy (no CSP or Trusted Types violations) for every page.
// Run: python -m http.server 8080 & node tests/site-check.mjs http://127.0.0.1:8080
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const base = (process.argv[2] || "http://127.0.0.1:8080").replace(/\/$/, "");
const pages = ["/", "/trust.html"];
const browser = await chromium.launch();
let failed = false;

for (const path of pages) {
  // 1) Security: load the page with its real policy and collect violations.
  const strict = await browser.newPage();
  const violations = [];
  strict.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Trusted Type/i.test(m.text())) violations.push(m.text());
  });
  strict.on("pageerror", (e) => violations.push("page error: " + e.message));
  await strict.goto(base + path, { waitUntil: "networkidle" });
  await strict.waitForTimeout(1500);
  const csp = await strict.$eval('meta[http-equiv="Content-Security-Policy"]', (m) => m.content).catch(() => "");
  if (!/require-trusted-types-for 'script'/.test(csp) || !/default-src 'none'/.test(csp)) {
    violations.push("Content Security Policy is missing or weakened");
  }
  await strict.close();

  // 2) Accessibility: axe needs to inject itself, so this pass bypasses the policy.
  const context = await browser.newContext({ bypassCSP: true, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: "networkidle" });
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  await context.close();

  const label = path.padEnd(12);
  if (violations.length) {
    failed = true;
    console.log(`✗ ${label} security: ${violations.length} problem(s)`);
    violations.forEach((v) => console.log("    " + v));
  } else console.log(`✓ ${label} security: no policy violations`);
  if (axe.violations.length) {
    failed = true;
    console.log(`✗ ${label} accessibility: ${axe.violations.length} rule(s) failed`);
    axe.violations.forEach((v) => console.log(`    [${v.impact}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`));
  } else console.log(`✓ ${label} accessibility: ${axe.passes.length} rules passed, 0 violations`);
}

await browser.close();
process.exit(failed ? 1 : 0);
