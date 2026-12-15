(() => {
  const video = document.querySelector(".hero-video");
  const poster = document.querySelector(".hero-photo img");
  const toggle = document.querySelector(".hero-motion-toggle");
  if (!video || !poster || !toggle) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || navigator.connection?.saveData) return;

  function updateControl(paused) {
    toggle.setAttribute("aria-label", paused ? "背景動画を再生" : "背景動画を一時停止");
    toggle.firstElementChild.textContent = paused ? "▶" : "Ⅱ";
  }

  video.addEventListener("playing", () => {
    video.classList.add("is-playing");
    toggle.hidden = false;
    updateControl(false);
  });
  video.addEventListener("pause", () => updateControl(true));
  video.addEventListener("error", () => {
    video.classList.remove("is-playing");
    toggle.hidden = true;
  });

  toggle.addEventListener("click", async () => {
    if (video.paused) {
      try {
        await video.play();
      } catch {
        video.classList.remove("is-playing");
        toggle.hidden = true;
      }
    } else {
      video.pause();
    }
  });

  motion.addEventListener("change", (event) => {
    if (event.matches) video.pause();
  });

  async function start() {
    if (motion.matches) return;
    video.src = video.dataset.src;
    video.muted = true;
    try {
      await video.play();
    } catch {
      // Autoplay may be blocked. Keep displaying the still image.
    }
  }

  if (poster.complete) {
    start();
  } else {
    poster.addEventListener("load", start, { once: true });
  }
})();
