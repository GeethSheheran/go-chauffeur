# GoChat Google Sheets connection

The browser posts name, phone, message, conversation reference and message type to `/api/chat`. The server validates the fields and sends them, with a private shared secret, to the Apps Script web app. Initial submissions and follow-ups create separate rows sharing the conversation reference.

Set these server-only values in `.env.local` for development, and in the hosting platform's runtime environment for production:

```env
GOCHAT_SHEETS_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
GOCHAT_SHEETS_SECRET=your-private-random-secret
```

The secret must match `GOCHAT_SECRET` in Apps Script's Script Properties. The script also needs `SPREADSHEET_ID`, and the sheet tab must be named `Enquiries`. Use a private random secret for production, not the dummy setup value. For Cloudflare deployments, configure the values as Worker runtime secrets; the build sanitizer deliberately removes private environment values from build output.

The Apps Script web app should execute as its owner and allow Anyone to access the endpoint. Its `doPost` must check the secret before writing and return JSON `{ "ok": true }` only after saving the row. Google Sheets sharing can remain private. The website proxy rejects upstream JSON errors even if Apps Script returns HTTP 200.

Expected JSON fields: `secret`, `from_name`, `phone`, `message`, `conversation_id`, `message_type` (`New enquiry` or `Follow-up`). The optional initial message may be empty.

Chat replies are fixed acknowledgements independent of saving. Errors appear only in the developer console, as requested. There is no delivery confirmation in the chat and no automatic retry. Refreshing clears the local conversation but does not delete saved rows. Each follow-up offers a WhatsApp link with the visitor's details and messages.

Run proxy checks with `node --experimental-strip-types --test src/lib/chat-route.test.ts`. Run mocked desktop/mobile checks with `npx playwright test --config playwright.chat.config.ts`; those checks do not write to Google Sheets.

After configuring the real URL and secret, send one clearly labelled test enquiry and verify its row in the sheet, then send a follow-up and verify the shared reference.
