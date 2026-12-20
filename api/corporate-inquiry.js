module.exports = async (req, res) => {
  const { TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY, CRM_INTAKE_KEY, CRM_INTAKE_SECRET } = process.env;
  res.setHeader("Cache-Control", "no-store");
  if (!TURNSTILE_SITE_KEY || !TURNSTILE_SECRET_KEY || !CRM_INTAKE_KEY || !CRM_INTAKE_SECRET) {
    return res.status(503).json({ error: "unavailable" });
  }
  if (req.method === "GET") return res.json({ siteKey: TURNSTILE_SITE_KEY });
  if (req.method !== "POST") return res.status(405).end();
  if (!req.headers["content-type"]?.startsWith("application/json")) return res.status(415).end();

  const { company = "", name, email, phone = "", message, token, receipt } = req.body ?? {};
  const validText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
  if (typeof company !== "string" || company.length > 150 || typeof phone !== "string" || phone.length > 32 || !validText(name, 100) || !validText(email, 254) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !validText(message, 3000) ||
      !validText(token, 2048) || !validText(receipt, 36) ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(receipt)) {
    return res.status(400).json({ error: "invalid" });
  }

  try {
    const verify = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: TURNSTILE_SECRET_KEY, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    const challenge = await verify.json();
    if (!challenge.success || challenge.action !== "corporate_inquiry" ||
        challenge.hostname !== req.headers.host) {
      return res.status(403).json({ error: "challenge" });
    }

    const result = await fetch("https://erp.realife-coating.com/api/method/erpnext_jp.crm_inquiry.receive_inquiry", {
      method: "POST",
      headers: {
        Authorization: "token " + CRM_INTAKE_KEY + ":" + CRM_INTAKE_SECRET,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        receipt_id: receipt,
        purpose: "inquiry",
        name: name.trim(),
        email: email.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        note_title: "【REALIFEコーポレート】お問い合わせ",
        note_lines: ["受付元: REALIFEコーポレートサイト", ...(company.trim() ? ["会社名: " + company.trim()] : []), ...message.trim().split(/\r?\n/)],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok || !(await result.json()).message?.lead) {
      return res.status(502).json({ error: "intake" });
    }
    return res.json({ received: true });
  } catch {
    return res.status(502).json({ error: "unavailable" });
  }
};
