/**
 * DAL-X weekly mailer (Google Apps Script).
 *
 * Sends the latest Decision Governance Weekly to everyone who signed up through the Google Form.
 * The email itself is built by the website at https://www.dal-x.com/weekly/email.json, so this
 * script only reads the subscriber list, sends, and remembers what it already sent.
 *
 *   - Checks the site every hour. When a new issue appears, it is sent once to every subscriber.
 *   - New signups get the current issue right away as a welcome email.
 *   - Every email carries a one-click unsubscribe link handled by this script.
 *
 * Setup is in scripts/weekly-mailer/README.md.
 */

const FORM_ID = '1znI-jgvT6V836QVzIza_kQeITJHgQoxcT1tRWkSGe1Q';
const FEED_URL = 'https://www.dal-x.com/weekly/email.json';
const SENDER_NAME = 'Jochanni Labs | DAL-X';
const REPLY_TO = 'kevin@jochannilabs.com';

const props = PropertiesService.getScriptProperties();

/** Run once from the editor. Creates the triggers and the unsubscribe signing key. */
function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendLatestIssue').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('onSignup').forForm(FormApp.openById(FORM_ID)).onFormSubmit().create();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  // Treat the issue that is live today as already delivered, so setup does not mass-send it.
  // Remove the next line (or run sendLatestIssueNow) if you want today's issue to go out too.
  if (!props.getProperty('LAST_SENT_ID')) props.setProperty('LAST_SENT_ID', fetchEmail_().id);
  Logger.log('Triggers created. Subscribers: %s', subscribers_().join(', '));
}

/** Hourly trigger. Sends the newest issue once, to every current subscriber. */
function sendLatestIssue() {
  const email = fetchEmail_();
  if (email.id === props.getProperty('LAST_SENT_ID')) return;
  deliverToAll_(email);
}

/** Manual: send the current issue to everyone now, even if it was already sent. */
function sendLatestIssueNow() {
  deliverToAll_(fetchEmail_());
}

/** Manual: send the current issue only to you, to see how it looks in your inbox. */
function sendTestToMe() {
  const me = Session.getEffectiveUser().getEmail();
  send_(fetchEmail_(), me, '[Test] ');
  Logger.log('Test sent to %s', me);
}

/** Form trigger. Welcomes a new subscriber with the current issue. */
function onSignup(e) {
  const address = addressFromResponse_(e.response);
  if (!address || isUnsubscribed_(address)) return;
  const sent = JSON.parse(props.getProperty('WELCOMED') || '[]');
  if (sent.indexOf(address) !== -1) return;
  send_(fetchEmail_(), address, 'Welcome. ');
  sent.push(address);
  props.setProperty('WELCOMED', JSON.stringify(sent));
}

/** Web app endpoint for the unsubscribe link. Deploy as: execute as me, access anyone. */
function doGet(e) {
  const address = String((e.parameter && e.parameter.e) || '').toLowerCase();
  const ok = address && e.parameter.t === token_(address);
  if (ok) {
    const list = unsubscribed_();
    if (list.indexOf(address) === -1) list.push(address);
    props.setProperty('UNSUBSCRIBED', JSON.stringify(list));
  }
  const message = ok
    ? 'You are unsubscribed from the DAL-X weekly brief. You will not receive further issues.'
    : 'This unsubscribe link is not valid. Reply to any issue and Kevin will remove you.';
  return HtmlService.createHtmlOutput(
    '<div style="font:16px/1.6 -apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:64px auto;padding:0 16px;color:#1d1612">' +
    '<p style="font:700 12px monospace;letter-spacing:2px;color:#e27539;text-transform:uppercase">Jochanni Labs</p>' +
    '<p>' + message + '</p><p><a style="color:#b4511b" href="https://www.dal-x.com/weekly/">dal-x.com/weekly</a></p></div>'
  ).setTitle('Unsubscribe');
}

/** Manual: list who would receive the next issue. */
function listSubscribers() {
  Logger.log(subscribers_().join('\n') || '(none)');
}

// ----------------------------------------------------------------------------------------------

function deliverToAll_(email) {
  const list = subscribers_();
  const failed = [];
  list.forEach((address) => {
    try { send_(email, address, ''); } catch (err) { failed.push(address + ': ' + err.message); }
  });
  props.setProperty('LAST_SENT_ID', email.id);
  Logger.log('Sent %s to %s of %s subscribers.', email.id, list.length - failed.length, list.length);
  if (failed.length) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Weekly mailer: some sends failed', failed.join('\n'));
  }
}

function send_(email, address, subjectPrefix) {
  const unsubscribe = unsubscribeUrl_(address);
  GmailApp.sendEmail(address, subjectPrefix + email.subject, email.text.split(email.unsubscribePlaceholder).join(unsubscribe), {
    htmlBody: email.html.split(email.unsubscribePlaceholder).join(unsubscribe),
    name: SENDER_NAME,
    replyTo: REPLY_TO,
  });
}

function fetchEmail_() {
  const res = UrlFetchApp.fetch(FEED_URL + '?t=' + Date.now(), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Feed returned HTTP ' + res.getResponseCode());
  const email = JSON.parse(res.getContentText());
  if (!email.id || !email.html || !email.subject) throw new Error('Feed is missing fields');
  return email;
}

function subscribers_() {
  const seen = {};
  const removed = unsubscribed_();
  FormApp.openById(FORM_ID).getResponses().forEach((r) => {
    const address = addressFromResponse_(r);
    if (address && removed.indexOf(address) === -1) seen[address] = true;
  });
  return Object.keys(seen);
}

/** Uses the form's collected email if enabled, otherwise any question whose title mentions email. */
function addressFromResponse_(response) {
  const candidates = [];
  try { candidates.push(response.getRespondentEmail()); } catch (err) { /* collection off */ }
  response.getItemResponses().forEach((ir) => {
    if (/e-?mail/i.test(ir.getItem().getTitle())) candidates.push(String(ir.getResponse()));
  });
  const found = candidates.map((s) => String(s || '').trim().toLowerCase()).filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  return found[0] || null;
}

function unsubscribed_() {
  return JSON.parse(props.getProperty('UNSUBSCRIBED') || '[]');
}

function isUnsubscribed_(address) {
  return unsubscribed_().indexOf(address) !== -1;
}

function token_(address) {
  const sig = Utilities.computeHmacSha256Signature(address, props.getProperty('SECRET'));
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '');
}

function unsubscribeUrl_(address) {
  const base = ScriptApp.getService().getUrl();
  if (!base) return 'mailto:' + REPLY_TO + '?subject=Unsubscribe';
  return base + '?e=' + encodeURIComponent(address) + '&t=' + token_(address);
}
