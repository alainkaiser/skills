# Review guide artifact

A review guide is a Markdown pull request artifact that reviewers open from the pull request's **Artifacts** tab. It holds the detail that the body leaves out: what the caps cut, and what the task-report rule sends to your reply. The body stays exactly as `SKILL.md` defines it, with or without a guide.

## Write the guide

Write `review-guide.md` in the capture directory in this shape. Drop a section that has nothing beyond the body. Leave the guide out when every section would repeat the body, as for a one-line fix.

```markdown
## Summary
<What the change does, how it works, and why, in one paragraph.>

## Code tour
- `<path>`: <what changed in the file and why>

## Visuals
<Every captured state or journey at full width, each under a heading.>

## Details
<The body's tables, diagrams, and snippets in full, without their caps.>

## Decisions
- <The choice, the main alternative, and why the change does not use it.>

## Verification
- <The check, the command or steps, and the result.>

## Risks and follow-ups
- <A condition and its effect, a rollout step, a known limit, or follow-up work.>
```

- **Summary** lets a reviewer who reads only the guide understand the change.
- **Code tour** covers every file in the diff, in the order a reviewer reads them: the entry point, the code it calls, then the tests. One bullet groups generated files, lockfiles, and snapshots.
- **Visuals** keep the kind the Visuals section chose: screenshots for a state, a video for a behavior. Add the states, viewports, themes, and error cases that the body's cap left out. Put each image under a heading that names its viewport, theme, and state, with Before above After. Capture them with [capture.md](capture.md).
- **Details** list every changed endpoint, table, resource, dependency, or measured number, in the formats the body uses.
- **Decisions** hold only the choices a reviewer is likely to question.
- **Verification** lists each check you ran in this session with its real result, failures included. Quote only the output lines that show the result. Then list each check you skipped and the reason.
- **Risks and follow-ups** hold everything in **What else** and everything its cap left out.

Check every sentence against the code at the head, as in **Before Sending**. Check the text and every file for secrets, tokens, personal data, internal URLs, and local paths, because a guide on a public repository is public. Follow **Attribution**.

## Publish

Run `gh` from the capture directory so relative references resolve. Reference each file in the guide by its relative path, with a video alone in its paragraph as in the body, and pass one `--attach` per file:

```bash
gh pr-artifact publish <pull request URL> --name "Review guide" --body-file review-guide.md \
  --attach ./before-projects-375.png --attach ./after-projects-375.png
```

- Keep the name `Review guide`. Publishing under that name again saves a new version of your guide, tied to the current head commit. Publish again after every push that changes the patch.
- Attach up to 50 files, each within the size limits in the Attach section of [capture.md](capture.md).
- The command prints the status, the artifact number, the name, the source file, and a reason. A non-zero exit with a saved guide means an upload failed. Read the reason, fix the cause, such as a file over the size limit, and run the command again.
- When nothing was saved, leave the pull request as it is and give the error in your reply.
- Give the guide's URL in your reply: `gh pr-artifact view <pull request URL> <number> --json url --jq .url`. During the preview, a reviewer sees the guide only after enabling **Pull Request Artifacts** under **Feature preview**.

`gh pr-artifact publish --help` lists the other options.
