(() => {
  const form = document.querySelector(".recruit-inquiry");
  if (!form) return;

  const { name, email, message } = form.elements;
  const button = form.querySelector('button[type="submit"]');
  const recipient = form.querySelector(".recruit-mail-link").href;

  for (const field of [name, message]) {
    field.addEventListener("input", () => field.setCustomValidity(""));
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    for (const field of [name, message]) {
      field.setCustomValidity(field.value.trim() ? "" : "内容を入力してください。");
    }
    if (!form.reportValidity()) return;

    const body = [
      "お名前: " + name.value.trim(),
      "メールアドレス: " + email.value.trim(),
      "",
      "お問い合わせ内容",
      message.value.trim().replace(/\r?\n/g, "\r\n"),
    ].join("\r\n");
    window.location.href = recipient + "&body=" + encodeURIComponent(body);
  });
  button.disabled = false;
})();
