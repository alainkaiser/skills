#!/usr/bin/env node
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { browserOption, browserUsage, checkBrowser, openSession, parseViewport, readFunction, usageError, warmUp } from "./playwright.mjs";

const usage = `Usage: node record-video.mjs --journey <file>
  [--before-url <url> [--before-label <text>]] [--after-url <url> [--after-label <text>]]
  [--setup <file>] [--ready <selector>] [--caption <text>] [--out <file.webm>] [--viewport <width>x<height>]
  [--corner top-right|top-left|bottom-right|bottom-left] [--reduced-motion] [--real-time] ${browserUsage}
At least one side is required; with both, the video shows Before and then After.
Exit codes: 1 recording failed, 2 bad arguments, 3 a tool is missing (the message says which).`;

const fail = (message) => usageError(usage, message);

let values;
try {
  ({ values } = parseArgs({
    options: {
      journey: { type: "string" },
      ready: { type: "string" },
      "real-time": { type: "boolean", default: false },
      setup: { type: "string" },
      "before-url": { type: "string" },
      "before-label": { type: "string" },
      "after-url": { type: "string" },
      "after-label": { type: "string" },
      caption: { type: "string", default: "" },
      out: { type: "string", default: "pr-video.webm" },
      viewport: { type: "string", default: "1280x720" },
      corner: { type: "string", default: "top-right" },
      "reduced-motion": { type: "boolean", default: false },
      browser: browserOption,
      "install-browser": { type: "boolean", default: false },
    },
  }));
} catch (error) {
  fail(error.message);
}

const journey = readFunction(usage, values.journey, "journey");
const setup = readFunction(usage, values.setup, "setup");
const corner = /^(top|bottom)-(left|right)$/.exec(values.corner);
const phases = [
  { title: "Before", color: "#f5a524", url: values["before-url"], label: values["before-label"] },
  { title: "After", color: "#2fd08a", url: values["after-url"], label: values["after-label"] },
];
if (!journey) fail("--journey is required.");
if (!phases.some(phase => phase.url)) fail("Give --before-url, --after-url, or both.");
for (const phase of phases) {
  if (phase.label && !phase.url) fail(`--${phase.title.toLowerCase()}-label requires a matching URL.`);
}
if (values.ready !== undefined && !values.ready.trim()) fail("--ready cannot be empty.");
if (!corner) fail("--corner must be top-right, top-left, bottom-right, or bottom-left.");
if (!values.out.endsWith(".webm")) fail("--out must end in .webm.");
checkBrowser(usage, values.browser);

const out = resolve(values.out);
const { width, height } = parseViewport(usage, values.viewport);
const [, vertical, horizontal] = corner;

const size = n => `${Math.round(n * Math.max(1, Math.min(width / 1280, height / 720)))}px`;
const edge = `${vertical}: ${size(14)}; ${horizontal}: ${size(14)};`;
const panel = `position: fixed; box-sizing: border-box; background: rgba(18, 22, 30, .91); color: white;
  border-radius: ${size(9)}; box-shadow: 0 2px 8px #0002; font: 600 ${size(14)}/1.35 system-ui, sans-serif;`;

const badge = ({ title, color }) => `<div style="${panel} ${edge} display: flex; align-items: center; gap: ${size(8)}; max-width: min(64vw, ${size(260)}); white-space: nowrap; padding: ${size(6)} ${size(11)};">
  <span style="flex: none; width: ${size(7)}; height: ${size(7)}; border-radius: 50%; background: ${color};"></span>${title}<span style="color: #c3cbd6; font-weight: 450; overflow: hidden; text-overflow: ellipsis;">%TEXT%</span>
</div>`;

const caption = at => `<div style="${panel} ${at}: ${size(at === vertical ? 58 : 18)}; left: 50%; transform: translateX(-50%); width: max-content; max-width: 92vw;
  padding: ${size(8)} ${size(14)}; text-align: center; overflow-wrap: anywhere; font-size: ${size(width < 600 ? 15 : 18)}; font-weight: 500;">%TEXT%</div>`;

const cfg = {
  out, width, height,
  ready: values.ready,
  reducedMotion: values["reduced-motion"],
  realTime: values["real-time"],
  point: `width: ${size(24)}; height: ${size(24)}; border-radius: 50%; background: #528eff24; box-shadow: 0 0 0 2px #528effbf;`,
  intro: values.caption,
  caption: { bottom: caption("bottom"), top: caption("top") },
  phases: phases.filter(phase => phase.url).map(phase => ({ url: phase.url, label: phase.label, badge: badge(phase) })),
};

const code = `async page => {
  const cfg = ${JSON.stringify(cfg)};
  const journey = (
${journey}
  );
  const setup = ${setup ? `(\n${setup}\n  )` : "null"};
  const overlay = (html, text = '') => page.screencast.showOverlay(html.replace('%TEXT%', () => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')));
  const sleep = ms => page.waitForTimeout(ms);
  let caption;
  const say = async (text, { at = 'bottom' } = {}) => {
    await caption?.dispose();
    caption = text ? await overlay(cfg.caption[at], text) : null;
  };
  const viewport = { width: cfg.width, height: cfg.height };
  await page.setViewportSize(viewport);
  if (cfg.reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
  const load = url => page.goto(url, { waitUntil: 'load', timeout: 60000 });

  let cover;
  for (const [index, phase] of cfg.phases.entries()) {
    await load(phase.url);
    if (setup) {
      await setup(page);
      await load(phase.url);
    }
    if (cfg.ready) await page.locator(cfg.ready).waitFor();
    await page.evaluate(async () => { await document.fonts.ready; });
    let badge;
    const setBadge = async label => {
      await badge?.dispose();
      badge = await overlay(phase.badge, label);
    };
    await setBadge(phase.label);
    if (cfg.intro) await say(cfg.intro);
    if (cover) {
      await cover.dispose();
      await page.evaluate(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => !sheet.prVeil); });
    } else {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.screencast.start({ path: cfg.out, size: viewport, fps: 30 });
    }
    await sleep(cfg.intro ? 2500 : 1800);
    if (cfg.intro) await say(null);
    const actions = cfg.realTime ? null : await page.screencast.showActions({
      cursor: 'pointer', duration: 450, style: { title: 'display: none', point: cfg.point },
    });
    const slowMotion = async (step, playbackRate = 0.25) => {
      if (cfg.realTime) throw new Error('Remove slowMotion for a --real-time recording.');
      const cdp = await page.context().newCDPSession(page);
      await setBadge(playbackRate + '× speed');
      await cdp.send('Animation.enable');
      await cdp.send('Animation.setPlaybackRate', { playbackRate });
      const running = await page.evaluateHandle(() => new Set(document.getAnimations()));
      try {
        await step();
        await sleep(150);
        await page.waitForFunction(existing => document.getAnimations().every(a =>
          existing.has(a) || a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity
        ), running, { timeout: 15000, polling: 100 });
      } finally {
        await running.dispose();
        await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
        await cdp.detach();
        await setBadge(phase.label);
      }
    };

    let finalShown = false;
    const showResult = async (locator, { final = false } = {}) => {
      await locator?.waitFor();
      if (final) await actions?.dispose();
      await sleep(final ? 3000 : 2500);
      finalShown = final;
    };
    await journey(page, { say, showResult, slowMotion });
    if (!finalShown) await showResult(null, { final: true });

    if (index + 1 < cfg.phases.length) {
      // Playwright restores overlays asynchronously after navigation. Cover the first paint too.
      cover = await page.addInitScript(() => {
        if (window !== window.top) return;
        const sheet = new CSSStyleSheet();
        sheet.replaceSync('html::before { content: ""; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; background: Canvas; color-scheme: light dark; }');
        sheet.prVeil = true;
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      });
      await say(null);
      await badge.dispose();
    }
  }
  await page.screencast.stop();
}`;

await warmUp(cfg.phases.map(phase => phase.url));
rmSync(out, { force: true });
const session = openSession({ browser: values.browser, installBrowser: values["install-browser"] });
const recorded = session.runCode(code);
session.close();
if (!recorded || !existsSync(out)) {
  rmSync(out, { force: true });
  console.error("The recording failed; no video was written. Fix the journey or setup and run again.");
  process.exit(1);
}
console.log(out);
