import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

function capture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "pr-capture-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return {
    write: (name, source) => writeFileSync(join(cwd, name), source),
    run: (name, ...args) => {
      const script = fileURLToPath(new URL(`../scripts/${name}.mjs`, import.meta.url));
      const path = execFileSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", stdio: "pipe" }).trim();
      return readFileSync(path);
    },
  };
}

const html = body => "data:text/html," + encodeURIComponent(body);

test("a narrow screenshot frames the requested container after the steps", t => {
  const { write, run } = capture(t);
  const url = html('<style>body{margin:0}main{margin:16px;height:120px}</style><main hidden>Settings</main>');
  write("steps.js", "async page => page.locator('main').evaluate(el => el.hidden = false)");
  const args = ["--url", url, "--viewport", "375x812", "--selector", "main", "--steps", "steps.js", "--out", "panel.png"];
  const png = run("screenshot", ...args);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [343, 120]);
  assert.throws(() => run("screenshot", ...args, "--full-page"), { status: 2 });
});

test("the recording starts on the app, holds each result once and ends on After", t => {
  const { write, run } = capture(t);
  const side = color => html(`<title>${color}</title><body style="background:red">
    <button onclick="document.body.style.background='black'">Open</button>
    <button onclick="document.body.style.background='${color}'">Apply</button>
  <script>
    window.exposed = document.adoptedStyleSheets.some(sheet => [...sheet.cssRules].some(rule => rule.cssText.includes('data:image')));
    setTimeout(() => { document.body.style.background = 'white'; document.body.id = 'ready'; }, 200);
  </script>`);
  write("setup.js", `async page => {
    await page.context().addCookies([{ url: 'https://fixture.invalid', name: 'side', value: await page.title() }]);
  }`);
  write("journey.js", `async (page, { say, showResult }) => {
    if (await page.evaluate(() => window.exposed)) throw Error('The app could read another screen');
    const [cookie] = await page.context().cookies('https://fixture.invalid');
    if (cookie.value !== await page.title()) throw Error('Wrong setup for ' + await page.title());
    await say('Review the change');
    await page.getByText('Open').click();
    await showResult();
    await page.getByText('Apply').click();
    await showResult(page.getByText('Apply'), { final: true });
  }`);
  const webm = run("record-video", "--before-url", side("gray"), "--after-url", side("silver"),
    "--viewport", "376x812", "--setup", "setup.js", "--ready", "#ready", "--journey", "journey.js", "--real-time");
  write("check.js", `async page => page.evaluate(async src => {
    const video = document.querySelector('video');
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(Error('Cannot decode the WebM'));
      video.src = src;
    });
    if (!(video.duration >= 14.5 && video.duration < 18)) throw Error('Unexpected duration ' + video.duration);
    const ctx = document.createElement('canvas').getContext('2d');
    for (const [time, gray] of [
      [0.1, 255], [3, 0], [6.5, 128],
      [8.6, 255], [11, 0], [video.duration - 0.1, 192],
    ]) {
      await new Promise(resolve => { video.onseeked = resolve; video.currentTime = time; });
      ctx.drawImage(video, 0, 0, 300, 150);
      const rgb = ctx.getImageData(150, 75, 1, 1).data.slice(0, 3);
      if (rgb.some(value => Math.abs(value - gray) > 10)) throw Error('Wrong screen at ' + time + 's: ' + rgb);
    }
  }, 'data:video/webm;base64,${webm.toString("base64")}')`);
  run("screenshot", "--url", html("<video muted></video>"), "--steps", "check.js", "--out", "playback.png");
});

test("slow motion waits for the triggered animation and ignores existing motion", t => {
  const { write, run } = capture(t);
  const url = html(`<button onclick="this.animate([{opacity:0},{opacity:1}],300).onfinish=()=>this.textContent='Done'">Open</button>
    <script>document.body.animate([{color:'blue'},{color:'red'}],60000)</script>`);
  write("motion.js", `async (page, { slowMotion }) => {
    const button = page.getByRole('button');
    await slowMotion(() => button.click());
    if (await button.textContent() !== 'Done') throw Error('The transition is still running');
  }`);
  run("record-video", "--after-url", url, "--journey", "motion.js", "--viewport", "390x844");
});
