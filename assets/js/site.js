(() => {
  const doc = document.documentElement;

  // Hero mask reveal. The inline head script adds a 1.2s fallback too.
  const revealHero = () => doc.classList.add("is-ready");
  requestAnimationFrame(() => requestAnimationFrame(revealHero));

  // Section entrances
  const revealItems = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window && revealItems.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    revealItems.forEach((el) => io.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add("is-in"));
  }

  // Header shadow after scroll
  const header = document.querySelector("[data-header]");
  if (header) {
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Mobile menu: close on link, Escape, or outside click
  const menu = document.querySelector(".menu");
  if (menu) {
    menu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        menu.open = false;
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        const summary = menu.querySelector("summary");
        if (summary) summary.focus();
      }
    });
    document.addEventListener("click", (event) => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
  }

  // Attack-path stage switcher
  document.querySelectorAll("[data-attack]").forEach((attack) => {
    const buttons = Array.from(attack.querySelectorAll("[data-stage]"));
    const panels = Array.from(attack.querySelectorAll("[data-stage-panel]"));
    if (!buttons.length || !panels.length) return;

    const select = (index) => {
      buttons.forEach((button, i) => {
        button.setAttribute("aria-selected", i === index ? "true" : "false");
        button.tabIndex = i === index ? 0 : -1;
      });
      panels.forEach((panel, i) => {
        panel.hidden = i !== index;
      });
    };

    buttons.forEach((button, i) => {
      button.addEventListener("click", () => select(i));
      button.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const next =
          event.key === "ArrowRight"
            ? (i + 1) % buttons.length
            : (i - 1 + buttons.length) % buttons.length;
        buttons[next].focus();
        select(next);
      });
    });

    select(0);
  });

  // Copy code blocks
  document.querySelectorAll(".prose pre").forEach((pre) => {
    const code = pre.querySelector("code");
    if (!code) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy code to clipboard");
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.innerText);
        button.textContent = "Copied";
        window.setTimeout(() => {
          button.textContent = "Copy";
        }, 1600);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = "Selected";
        window.setTimeout(() => {
          button.textContent = "Copy";
        }, 2400);
      }
    });
    pre.appendChild(button);
  });

  // Respect reduced motion for the one autoplaying clip
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  document.querySelectorAll("video[data-autoplay]").forEach((video) => {
    if (reduceMotion.matches) {
      video.removeAttribute("autoplay");
      video.pause();
    } else {
      video.play().catch(() => {});
    }
  });

  // Click-to-play demos on the projects page
  document.querySelectorAll("[data-demo]").forEach((demo) => {
    const button = demo.querySelector(".demo__play");
    const video = demo.querySelector("video");
    const poster = demo.querySelector(".demo__poster");
    if (!button || !video) return;
    button.addEventListener("click", () => {
      if (poster) poster.hidden = true;
      button.hidden = true;
      video.hidden = false;
      video.play().catch(() => {});
    });
  });
})();
