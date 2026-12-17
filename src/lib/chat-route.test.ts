import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/chat/route.ts";

const payload = { from_name: "Test Traveller", phone: "+94771234567", message: "", conversation_id: "test-reference", message_type: "New enquiry" };
function request(body = payload) {
  return new Request("http://localhost/api/chat", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify(body) });
}

test("Google Sheets proxy validates requests and checks upstream JSON without leaking secrets", async () => {
  const oldFetch = globalThis.fetch;
  const oldUrl = process.env.GOCHAT_SHEETS_URL;
  const oldSecret = process.env.GOCHAT_SHEETS_SECRET;
  try {
    delete process.env.GOCHAT_SHEETS_URL;
    delete process.env.GOCHAT_SHEETS_SECRET;
    assert.equal((await POST(request())).status, 503);
    process.env.GOCHAT_SHEETS_URL = "https://script.google.com/macros/s/test-deployment/exec";
    process.env.GOCHAT_SHEETS_SECRET = "server-only-test-secret";
    let calls = 0;
    globalThis.fetch = async (_url, options) => {
      calls++;
      assert.deepEqual(JSON.parse(String(options?.body)), { ...payload, secret: "server-only-test-secret" });
      return Response.json({ ok: true });
    };
    assert.equal((await POST(request({ ...payload, phone: "123" }))).status, 400);
    assert.equal(calls, 0);
    const response = await POST(request());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(calls, 1);
    const localRequest = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3000", Origin: "http://127.0.0.1:3000" },
      body: JSON.stringify(payload),
    });
    assert.equal((await POST(localRequest)).status, 200);
    const foreignRequest = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:3000", Origin: "https://untrusted.example" },
      body: JSON.stringify(payload),
    });
    assert.equal((await POST(foreignRequest)).status, 403);
    globalThis.fetch = async () => Response.json({ ok: false, error: "Unauthorized" });
    assert.equal((await POST(request())).status, 502);
    globalThis.fetch = async () => new Response("Sign in to Google");
    assert.equal((await POST(request())).status, 502);
    globalThis.fetch = async () => { throw new Error("network failed"); };
    assert.equal((await POST(request())).status, 502);
    process.env.GOCHAT_SHEETS_URL = "https://untrusted.example/exec";
    assert.equal((await POST(request())).status, 503);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.GOCHAT_SHEETS_URL; else process.env.GOCHAT_SHEETS_URL = oldUrl;
    if (oldSecret === undefined) delete process.env.GOCHAT_SHEETS_SECRET; else process.env.GOCHAT_SHEETS_SECRET = oldSecret;
  }
});
