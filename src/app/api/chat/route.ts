function reply(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  // Next.js may normalize 127.0.0.1 to localhost internally; use the incoming host.
  const expectedOrigin = `${requestUrl.protocol}//${request.headers.get("host") || requestUrl.host}`;
  if (origin && origin !== expectedOrigin) return reply({ ok: false }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return reply({ ok: false }, 415);

  let data;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return reply({ ok: false }, 413);
    data = JSON.parse(raw);
  } catch {
    return reply({ ok: false }, 400);
  }
  if (!data || typeof data !== "object") return reply({ ok: false }, 400);
  const { from_name, phone, message, conversation_id, message_type } = data;
  if (
    typeof from_name !== "string" || !from_name.trim() || from_name.length > 100 ||
    typeof phone !== "string" || phone.length > 30 || !/^\+?[\d\s().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, "")) ||
    typeof message !== "string" || message.length > 2000 ||
    typeof conversation_id !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(conversation_id) ||
    !["New enquiry", "Follow-up"].includes(message_type)
  ) return reply({ ok: false }, 400);

  const endpoint = process.env.GOCHAT_SHEETS_URL;
  const secret = process.env.GOCHAT_SHEETS_SECRET;
  if (!endpoint || !secret) return reply({ ok: false, error: "Chat storage is not configured" }, 503);
  try {
    const url = new URL(endpoint);
    if (url.origin !== "https://script.google.com" || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname) || url.search || url.hash) {
      return reply({ ok: false, error: "Invalid chat storage configuration" }, 503);
    }
    const result = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from_name: from_name.trim(), phone: phone.trim(), message: message.trim(), conversation_id, message_type, secret }),
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    // Apps Script may return HTTP 200 even when its JSON reports an error.
    if (!result.ok || (await result.json()).ok !== true) return reply({ ok: false, error: "Could not save enquiry" }, 502);
    return reply({ ok: true });
  } catch {
    return reply({ ok: false, error: "Could not save enquiry" }, 502);
  }
}
