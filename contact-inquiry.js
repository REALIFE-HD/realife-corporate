(async () => {
  const form = document.querySelector(".corporate-inquiry");
  const button = form.querySelector("button");
  const status = document.querySelector("#inquiry-status");
  const email = form.elements.email;
  const confirmation = form.elements.emailConfirmation;
  const validateEmail = () => {
    const matches = email.value.trim() === confirmation.value.trim();
    confirmation.setCustomValidity(!confirmation.value || matches ? "" : "メールアドレスが一致しません。");
    return matches;
  };
  email.addEventListener("input", validateEmail);
  confirmation.addEventListener("input", validateEmail);
  const endpoint = "/api/corporate-inquiry";
  let token;
  let widget;
  let receipt = crypto.randomUUID();
  let sending = false;
  const fallback = "送信できませんでした。時間をおいて再試行するか、info@realife-biz.com までご連絡ください。";
  try {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error();
    const { siteKey } = await response.json();
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    const setToken = (value) => {
      token = value;
      button.disabled = sending || !token;
    };
    widget = window.turnstile.render("#inquiry-challenge", {
      sitekey: siteKey,
      action: "corporate_inquiry",
      callback: setToken,
      "expired-callback": () => setToken(null),
      "error-callback": () => { setToken(null); status.textContent = fallback; },
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!validateEmail()) {
        confirmation.reportValidity();
        return;
      }
      if (!token || sending) return;
      sending = true;
      button.disabled = true;
      status.textContent = "送信しています。";
      try {
        const formData = new FormData(form);
        formData.delete("emailConfirmation");
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...Object.fromEntries(formData), token, receipt }),
        });
        if (!response.ok || !(await response.json()).received) throw new Error();
        status.textContent = "お問い合わせを受け付けました。";
        form.reset();
        receipt = crypto.randomUUID();
      } catch {
        status.textContent = fallback;
      } finally {
        sending = false;
        setToken(null);
        window.turnstile.reset(widget);
      }
    });
  } catch {
    status.textContent = fallback;
  }
})();
