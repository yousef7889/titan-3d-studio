export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/assets/")) {
      const sfs = (request.headers.get("sec-fetch-site") || "").toLowerCase();
      if (sfs === "cross-site") {
        return new Response("Forbidden", { status: 403 });
      }
      const assetResp = await env.ASSETS.fetch(request);
      const ah = new Headers(assetResp.headers);
      ah.set("Cache-Control", "public, max-age=31536000, immutable");
      ah.set("X-Content-Type-Options", "nosniff");
      return new Response(assetResp.body, { status: assetResp.status, statusText: assetResp.statusText, headers: ah });
    }

    if (url.pathname === "/api/order") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
          },
        });
      }
      if (request.method !== "POST") {
        return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
          status: 405,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      try {
        const data = await request.json().catch(() => ({}));
        const tcode = data.tracking_code || ("TTN-" + Math.floor(100000 + Math.random() * 900000));
        const itemsText = Array.isArray(data.items) && data.items.length
          ? data.items.map((it) => `  • ${it.title || "محصول"} × ${it.qty || 1}`).join("\n")
          : "";

        const msg = [
          `🛍️ سفارش جدید از ${data.site_brand || "TITAN 3D"}`,
          `🔖 کد پیگیری: ${tcode}`,
          `👤 نام: ${data.customer_name || "ثبت نشده"}`,
          `📞 تماس: ${data.customer_contact || "ثبت نشده"}`,
          data.customer_address ? `📍 آدرس: ${data.customer_address}` : "",
          itemsText ? `📦 اقلام:\n${itemsText}` : "",
          `💰 مبلغ: ${Number(data.total_toman || 0).toLocaleString("en-US")} تومان`,
          data.note ? `📝 یادداشت: ${data.note}` : "",
        ].filter(Boolean).join("\n");

        let sent = false;
        const token = env.TELEGRAM_BOT_TOKEN || "";
        const chatId = env.TELEGRAM_CHAT_ID || "";
        if (token && chatId) {
          const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text: msg }),
          });
          sent = tgRes.ok;
        }
        return new Response(JSON.stringify({ ok: true, tracking_code: tcode, telegram_sent: sent }), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
          },
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: String(err) }), {
          status: 500,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
    }

    const resp = await env.ASSETS.fetch(request);
    const ct = resp.headers.get("content-type") || "";
    if (ct.includes("text/html")) {
      const h = new Headers(resp.headers);
      h.set("X-Frame-Options", "SAMEORIGIN");
      h.set("X-Content-Type-Options", "nosniff");
      h.set("Referrer-Policy", "same-origin");
      return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
    }
    return resp;
  },
};
