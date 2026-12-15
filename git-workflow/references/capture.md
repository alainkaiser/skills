# Capture and attach visuals

Capture the target branch before and the head branch after. Match viewport, data, theme, and starting state. Use test accounts and synthetic data. Check every file for sensitive content before attaching it.

Run the target in a separate worktree or use an existing preview. Follow the repository's setup and cleanup instructions. Run captures in a temporary directory outside the checkout. Replace `<skill folder>` with the directory containing this skill's `SKILL.md`.

## Tools

Use the Playwright scripts by default. They need Node 20 or newer. They use `playwright-cli` 0.1.22 or newer on PATH, otherwise `npx` runs `@playwright/cli@0.1.25`. No project install is needed.

- Both scripts use Playwright's headless Chrome for Testing in a private session. On macOS, the Codex sandbox can abort browser startup and trigger a crash dialog. Run captures with approved browser access outside that sandbox. The scripts stop before launch inside it.
- If the browser is missing, exit code 3 explains the download. Get approval before rerunning with `--install-browser`. Use `--browser chrome` only when the user wants the installed Google Chrome.
- If the user requests Ego or an authorized signed-in session is needed, run `ego-browser skill` and follow its local guide. Use a task tab and `page.screenshot({ path: absolutePath })`. For video, use an available Ego recording workflow only if it can match the journey and pacing below. Ego has its own API. The scripts here take Playwright journeys.
- If recording still fails, capture the key states as screenshots. Include the visuals you can make and report any gap and its cause to the user.

## Screenshots

Use screenshots alone for static changes, even if reaching the state takes several clicks. In a comparison table the reviewer gets about half the PR width per image.

```bash
node "<skill folder>/scripts/screenshot.mjs" --url http://localhost:3000/settings \
  --viewport 375x812 --selector main --out after-settings-375.png
```

- Run the same command on both sides with the corresponding URL and filename. Use `--color-scheme dark` for a dark theme row when the app follows system settings.
- Use `--setup setup.js` for sign-in or test data. The script reloads the URL. Use `--steps steps.js` with `async page => { ... }` to reach the state and wait for visible content, such as the actual error message.
- The default captures the viewport. Use `--selector` for one stable container with enough padding to keep labels, focus rings, and shadows. Use the viewport if a menu or tooltip extends beyond the container. Reserve `--full-page` for a change to the whole page.
- Compare the pair at table width. Remove unrelated space, dismiss unrelated overlays, and check for clipping or scroll differences. Keep the images free of badges and captions. If text is too small, frame a smaller region or stack the images at full width.
- For a design comparison, export the design frame and capture the built screen at its width.

## Videos

Show one matched journey, Before then After, under 60 seconds. A five-action comparison can take 35 to 40 seconds. Let short journeys finish sooner. Cut unrelated actions first.

1. Start the versions on separate ports. For separate sign-ins, use different hosts such as `127.0.0.1` and `localhost`. Cookies can span ports. Both sides use the same page.
2. Write `journey.js`. Wait for the result of each important action before giving the reviewer time to read it.

   ```js
   async (page, { say, showResult }) => {
     await say('Choose a delivery date');
     await page.getByRole('button', { name: 'Schedule' }).click();
     await showResult(page.getByRole('dialog'));
     await say('Confirm delivery', { at: 'top' });
     await page.getByRole('button', { name: 'Confirm' }).click();
     await showResult(page.getByRole('status').filter({ hasText: 'Scheduled' }), { final: true });
   }
   ```

3. Record both sides in one run.

   ```bash
   node "<skill folder>/scripts/record-video.mjs" --journey journey.js \
     --before-url http://127.0.0.1:3001/delivery --after-url http://localhost:3000/delivery \
     --ready 'button[name="schedule"]' --viewport 1280x900
   ```

4. Watch `pr-video.webm` at PR width. Check the first frame, the cut, and both results. Repeat at a narrow viewport if the behavior changes there. Fix obscured controls, loading flashes, or rushed captions and record again.

### Pacing and framing

- `--setup setup.js` runs `async page => { ... }` just before each side, then reloads its URL. A neutral cover hides the switch to After. Keep setup short. For asynchronous pages, set `--ready` to a selector visible only when the starting state is ready on both sides.
- The initial screen holds for 1.8 seconds. `--caption` puts a short line over that screen for 2.5 seconds instead. Skip title cards. Keep the optional `--before-label` and `--after-label` short. Move the badge with `--corner top-left`, `bottom-left`, or `bottom-right` if the default top right hides UI.
- `say(text)` shows a bottom caption until the next `say` or `say(null)`. Use `{ at: 'top' }` to clear a control. Give each caption a few words and at least two seconds on screen. Let one caption span quick actions.
- `showResult(locator)` waits for visibility and holds for 2.5 seconds. Mark the last result with `{ final: true }` for a single 3-second pause. If you omit the final call, end the journey as soon as the outcome appears. The recorder adds that pause automatically. Check for about 3 to 4 seconds of final reading time in playback.
- The default is 1280×720. Set `--viewport` to fit the page or `--out` to name the WebM. For a new flow, supply only `--after-url`. When the versions cannot run together, record each separately with the same journey.

### Motion and timing

For flicker, debounce, double clicks, or any timing fix, use `--real-time`. It removes the animated pointer's input delay. Keep the original timing between the trigger and the outcome. Put reading time outside that interval. If the bug requires a slow connection, reproduce the same network conditions on both sides and disclose them in a caption. For a startup bug, trigger the navigation inside the journey. Remove any request route after the step.

For a change to the motion itself, use `slowMotion` around just the trigger. It slows CSS transitions, CSS animations, and Web Animations. The badge shows the rate. Scripted frame updates keep their speed.

```js
const open = page.getByRole('button', { name: 'Open filters' });
await open.hover();
await slowMotion(() => open.click());
```

The default is quarter speed. Use `slowMotion(step, 0.5)` for half speed. For reduced motion, record the head alone with `--reduced-motion --caption "Reduced motion on"`.

### Format

GitHub recommends H.264 for playback in every browser. When `ffmpeg` is on PATH, convert each video: `ffmpeg -i pr-video.webm -c:v libx264 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -movflags +faststart pr-video.mp4`. Otherwise attach the WebM.

## Attach

Run `gh` from the capture directory so relative references resolve, and name the repository and branch, which `gh` cannot read outside a checkout: `gh pr create --repo <owner>/<repo> --head <branch> …` or `gh pr edit <number> --repo <owner>/<repo> …`. Reference each file in the body by its relative path and pass one `--attach` per file; `gh` uploads the files and rewrites the references.

- An image may sit in a table cell: `![after: dashboard at 375px](./after-dashboard-375.png)`.
- A video renders as a player only when its reference is alone in its paragraph: `![](./pr-video.webm)`. Two separate videos each get a bold label line, **Before** and **After**, in its own paragraph above the video.
- GitHub takes images up to 10 MB, and videos up to 10 MB, or 100 MB in a repository on a paid plan.
- When some uploads fail, `gh` still creates or updates the pull request and exits non-zero; attach the files that failed again with `gh pr edit`.
- A `gh` older than 2.99.0 has no `--attach`: mark each place with its file name as an HTML comment instead and list the absolute paths in your reply so the user can drag each file in on GitHub.
