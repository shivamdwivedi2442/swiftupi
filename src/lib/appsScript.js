export function buildAppsScriptTemplate({ webhookUrl, webhookSecret }) {
  const url = webhookUrl || "https://your-domain.com/api/webhooks/gmail-payment";
  const secret = webhookSecret || "YOUR_WEBHOOK_SECRET";

  return `// SwiftUPI Personal UPI Auto-Verify
// 1. Open https://script.google.com and create a new project.
// 2. Paste this file, then run setupTrigger() once and allow Gmail access.
// 3. A 1-minute time trigger now checks unread payment emails.
// 4. Payments matching your pending order are confirmed automatically.

const WEBHOOK_URL = '${url}';
const WEBHOOK_SECRET = '${secret}';

function checkPayments() {
  const threads = GmailApp.search('is:unread (FamPay OR "credited" OR "received")', 0, 20);

  threads.forEach(function (thread) {
    const messages = thread.getMessages();
    const message = messages[messages.length - 1];

    const payload = {
      emailSubject: message.getSubject(),
      emailBody: message.getPlainBody(),
      sender: message.getFrom()
    };

    const response = UrlFetchApp.fetch(WEBHOOK_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-webhook-secret': WEBHOOK_SECRET },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const code = response.getResponseCode();
    if (code === 200 || code === 404) {
      thread.markRead();
    }
  });
}

function setupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'checkPayments') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('checkPayments')
    .timeBased()
    .everyMinutes(1)
    .create();
}`;
}
