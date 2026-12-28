# Weekly mailer

Sends Decision Governance Weekly to everyone who signed up through the Google Form linked from
`/weekly` and `/cybersecurity`. Runs entirely in Google Apps Script under Kevin's Google account. The
website stays static.

- **The email** is built by the site on every deploy: `https://www.dal-x.com/weekly/email.json`
  (preview it in a browser at `https://www.dal-x.com/weekly/email.html`). It is generated from the
  newest `src/pages/weekly/YYYY-MM-DD/` issue plus the reviewed cyber cases updated in the week
  before it (`src/lib/weeklyEmail.js`). Publishing an issue the usual way is all it takes.
- **The script** (`Code.gs`) checks that URL every hour. When a new issue shows up, it sends it once
  to every form respondent, skipping anyone who unsubscribed. New signups get the current issue as a
  welcome email right away.

## One-time setup (about 5 minutes)

Use the Google account that owns the signup form.

1. Go to https://script.google.com and click **New project**. Name it `DAL-X weekly mailer`.
2. Replace the contents of `Code.gs` with this folder's `Code.gs`.
3. Click **Project Settings** (gear), tick **Show "appsscript.json" manifest file in editor**, then
   replace that file's contents with this folder's `appsscript.json`.
4. Back in the editor, choose `setup` from the function menu and click **Run**. Approve the
   permissions (send email as you, read your form, connect to dal-x.com). The log lists your
   current subscribers.
5. Click **Deploy > New deployment**, type **Web app**, execute as **Me**, access **Anyone**, then
   **Deploy**. This turns on the one-click unsubscribe link. Until this step, the link falls back to
   an email to kevin@jochannilabs.com.
6. Choose `sendTestToMe` and click **Run** to see the email in your own inbox.

`setup` treats the issue that is live today as already sent, so subscribers start with the next
issue. To send today's issue to everyone now, run `sendLatestIssueNow` once.

## Handy functions

| Function | What it does |
|---|---|
| `sendTestToMe` | Sends the current issue to you only |
| `listSubscribers` | Logs who will get the next issue |
| `sendLatestIssueNow` | Sends the current issue to everyone, even if already sent |

## Limits

A free Gmail account can send to about 100 recipients a day from Apps Script. A Google Workspace
account can send to 1,500. When the list approaches that, move sending to a newsletter service.

To stop Google Forms' own plain notification emails, open the form, go to **Responses**, open the
three-dot menu, and untick **Get email notifications for new responses**.
