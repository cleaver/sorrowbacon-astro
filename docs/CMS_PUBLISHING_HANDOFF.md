# CMS handoff: publish content and track Cloudflare builds

This note is for the separate SbCascade project. The Astro frontend is a static export: a published content change becomes visible after Cloudflare finishes a new build and deploy. The CMS must therefore distinguish a successful content save from content being live on the public site.

## Desired editor flow

1. An editor saves a comic as a draft, with no public rebuild.
2. The editor chooses **Publish**. The CMS publishes the content and queues a site rebuild.
3. The editor sees the build state in the CMS: queued, building, deployed, or failed. The CMS should identify which comic caused the request, who initiated it, and when it was requested and completed.
4. If a build fails, the CMS keeps the content published in the CMS, reports that the new site version is not live, shows a useful failure summary, and offers a retry. Retrying must not create duplicate content or lose the publication event.

The frontend build reads only published records. Unpublishing a previously published comic must also trigger a build so its public page and references disappear from the next static deployment.

## CMS work

- Add an explicit publish action and keep draft edits separate from the currently published version. Saving edits to a published comic should not silently publish them; the editor should choose **Publish changes**.
- After a successful transaction that changes public content, enqueue a durable deployment job. Do not make the editor wait on a full Astro build request.
- Add a deployment record with a stable ID, content reference, actor, event type, timestamps, Cloudflare build UUID, state, and a sanitized failure summary. Retain a history of attempts so a retry does not erase the previous failure.
- Ensure multiple publish events can be retried safely. Cloudflare suppresses duplicate Deploy Hook requests only while an earlier build is queued or initializing, so the CMS should coalesce events that have not started and still ensure the latest content is included.
- Provide authenticated CMS actions to inspect a deployment, refresh its state, and retry a failed or stale request.
- If publishing is reverted or new content arrives while a build is running, queue a follow-up build. A successful deployment should be marked live only when Cloudflare reports that build completed successfully.

## Cloudflare integration

The recommended first implementation is a production Workers Builds Deploy Hook called only from the CMS backend after the publish transaction commits. Cloudflare accepts an HTTP POST and returns a `build_uuid`, branch, and Worker name. The UUID is the reference the CMS can use for status tracking.

The hook URL is a bearer secret: possession is enough to trigger a build. Store it as a backend secret, never in browser code, source control, database-visible editor fields, or request logs. Restrict access to the CMS backend. Rotate it in Cloudflare if exposed. The hook should be scoped to the production branch.

Keep the Cloudflare API credential used to inspect builds in backend secret storage as well. Cloudflare's documented Builds API token is user-owned and grants **Workers Builds Configuration: Edit** (plus **Workers Scripts: Read** only when retrieving a Worker tag). Confirm the available permission model before provisioning it; do not place this token in the browser. The deployment record should save Cloudflare's UUID so the CMS can query the build list/status and retrieve the associated logs. Cloudflare retains build logs and build records for 90 days, so keep deployment state and the useful error summary in the CMS for longer-term support.

## Suggested implementation order

1. Agree on the CMS draft/published semantics and clarify how existing published content is represented.
2. Add migrations and tests for explicit publish/unpublish, transaction behavior, and deployment records.
3. Add a supervised/background job to POST the Deploy Hook, persist the response UUID, and retry transient failures with bounded backoff.
4. Add status refresh and sanitized logs/error display in the editor. Never show credentials or raw headers.
5. Test successful publish, unpublish, duplicate delivery, timeout, Cloudflare rejection, build failure, retry, and a second publish during an active build.
6. Configure production secrets and the production branch hook outside source control; verify one real publish end to end before relying on it.

## Cloudflare references

- [Workers Builds Deploy Hooks](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/)
- [Workers Builds API reference](https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/)
- [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
