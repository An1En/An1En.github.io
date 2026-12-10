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

  // Hack The Box live telemetry + editorial reveal animations
  const htbWidgets = document.querySelectorAll("[data-htb-live]");
  if (htbWidgets.length) {
    const formatNum = (val, decimals) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return String(val);
      return n.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    };

    const animateValue = (el, from, to, decimals, duration) => {
      if (reduceMotion.matches || from === to) {
        el.textContent = formatNum(to, decimals);
        return;
      }
      const start = performance.now();
      const step = (now) => {
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = from + (to - from) * eased;
        el.textContent = formatNum(current, decimals);
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          el.textContent = formatNum(to, decimals);
        }
      };
      requestAnimationFrame(step);
    };

    const formatAge = (iso) => {
      const d = iso ? new Date(iso) : null;
      if (!d || Number.isNaN(d.getTime())) return "recently";
      const minutes = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
      if (minutes < 2) return "just now";
      if (minutes < 60) return `${minutes} min ago`;
      const hours = Math.round(minutes / 60);
      if (hours < 36) return `${hours} h ago`;
      return `${Math.round(hours / 24)} d ago`;
    };

    htbWidgets.forEach((widget) => {
      const feedUrl = widget.getAttribute("data-htb-feed") || "assets/data/htb-profile.json";
      const apiUrl = widget.getAttribute("data-htb-api") || "";
      const syncBtn = widget.querySelector("[data-htb-sync]");
      const statusEl = widget.querySelector("[data-htb-status]");
      const barsEl = widget.querySelector("[data-htb-bars]");
      const readoutEl = widget.querySelector("[data-htb-readout]");
      const progressTrack = widget.querySelector("[data-htb-progress]");
      const progressFill = widget.querySelector(".htb-live__fill");
      const badgesEl = widget.querySelector("[data-htb-badges]");

      let currentData = null;
      let hasAnimatedIntro = false;
      let isVisible = false;

      const setText = (field, text) => {
        const el = widget.querySelector(`[data-htb-field="${field}"]`);
        if (el) el.textContent = text;
      };

      const renderBars = (weeklyXp) => {
        if (!barsEl || !Array.isArray(weeklyXp) || !weeklyXp.length) return;
        const maxXp = Math.max(...weeklyXp.map((w) => Number(w.xp) || 0), 1);
        const latest = weeklyXp[weeklyXp.length - 1];
        const defaultReadout = `Peak: ${formatNum(maxXp, 0)} XP · Latest week: ${formatNum(latest.xp, 0)} XP`;
        if (readoutEl) readoutEl.textContent = defaultReadout;

        barsEl.innerHTML = "";
        weeklyXp.forEach((week, idx) => {
          const xp = Number(week.xp) || 0;
          const pct = xp > 0 ? Math.max(10, Math.round((xp / maxXp) * 100)) : 5;
          const bar = document.createElement("div");
          bar.className = "htb-live__bar";
          bar.setAttribute("role", "listitem");
          bar.setAttribute("tabindex", "0");
          bar.setAttribute("aria-label", `${week.label}: ${formatNum(xp, 0)} XP`);
          if (xp === 0) bar.dataset.empty = "true";

          const fill = document.createElement("span");
          fill.className = "htb-live__bar-fill";
          fill.style.setProperty("--bar-h", `${pct}%`);
          fill.style.setProperty("--i", String(idx));
          bar.appendChild(fill);

          const showWeek = () => {
            if (readoutEl) readoutEl.textContent = `${week.label} · ${formatNum(xp, 0)} XP`;
          };
          const resetWeek = () => {
            if (readoutEl) readoutEl.textContent = defaultReadout;
          };
          bar.addEventListener("mouseenter", showWeek);
          bar.addEventListener("focus", showWeek);
          bar.addEventListener("mouseleave", resetWeek);
          bar.addEventListener("blur", resetWeek);

          barsEl.appendChild(bar);
        });
      };

      const applyData = (data, { pulse = false } = {}) => {
        const prev = currentData;
        currentData = data;

        const pct = data.levelXpTarget
          ? Math.min(100, Math.max(0, (Number(data.levelXp) / Number(data.levelXpTarget)) * 100))
          : 0;
        const pctLabel = `${pct.toFixed(1)}%`;

        setText("handle", data.handle || "@4n1En");
        setText("rank", data.rank || "Master");
        setText("rankLine", `${data.rank || "Master"} · ${data.grade || "Grade 1 / 3"}`);
        setText("grade", `${data.grade || "Grade 1 / 3"} · ${data.country || "India"}`);
        setText(
          "levelSub",
          `${formatNum(data.levelXp, 0)} / ${formatNum(data.levelXpTarget, 0)} XP`
        );
        setText("weeksSub", `${formatNum(data.activeWeeks, 0)} active weeks`);

        const nextLevel = (Number(data.level) || 0) + 1;
        if (widget.classList.contains("htb-live--compact")) {
          setText("meterLabel", `Level ${data.level} → ${nextLevel}`);
          setText("meterValue", pctLabel);
        } else {
          setText("meterLabel", `Level ${data.level} → ${nextLevel} progression`);
          setText(
            "meterValue",
            `${formatNum(data.levelXp, 0)} / ${formatNum(data.levelXpTarget, 0)} XP (${pctLabel})`
          );
        }

        if (progressTrack) progressTrack.setAttribute("aria-valuenow", String(Math.round(pct)));
        if (progressFill) progressFill.style.setProperty("--pct", pctLabel);

        const linkEl = widget.querySelector("[data-htb-link]");
        if (linkEl && data.profileUrl) linkEl.href = data.profileUrl;

        if (badgesEl && Array.isArray(data.badges)) {
          badgesEl.innerHTML = "";
          data.badges.forEach((badge) => {
            const li = document.createElement("li");
            li.textContent = badge;
            badgesEl.appendChild(li);
          });
        }

        renderBars(data.weeklyXp);

        widget.querySelectorAll("[data-htb-count]").forEach((el) => {
          const key = el.getAttribute("data-htb-count");
          const decimals = Number(el.getAttribute("data-decimals") || "0");
          const nextVal = Number(data[key]);
          if (!Number.isFinite(nextVal)) return;
          const prevVal = prev && Number.isFinite(Number(prev[key])) ? Number(prev[key]) : 0;
          if (!hasAnimatedIntro && isVisible) {
            animateValue(el, 0, nextVal, decimals, 900);
          } else if (prev && prevVal !== nextVal) {
            animateValue(el, prevVal, nextVal, decimals, 650);
          } else {
            el.textContent = formatNum(nextVal, decimals);
          }
        });

        if (isVisible) hasAnimatedIntro = true;

        if (statusEl) {
          const stamp = data.updatedAt || data.checkedAt || data.serverTime;
          statusEl.textContent = `Updated ${formatAge(stamp)} · checked hourly`;
          if (stamp && !Number.isNaN(new Date(stamp).getTime())) {
            statusEl.title = `Last HTB snapshot: ${new Date(stamp).toLocaleString()}`;
          }
        }

        if (pulse) {
          widget.classList.remove("is-updating");
          void widget.offsetWidth;
          widget.classList.add("is-updating");
          window.setTimeout(() => widget.classList.remove("is-updating"), 1200);
        }
      };

      const isLocalHost =
        window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";

      const fetchFeed = async ({ manual = false } = {}) => {
        const bust = `t=${Date.now()}`;
        const candidates = [];
        if (apiUrl && isLocalHost) {
          candidates.push(manual ? `${apiUrl}?refresh=1&${bust}` : `${apiUrl}?${bust}`);
        }
        candidates.push(`${feedUrl}?${bust}`);

        if (syncBtn && manual) {
          syncBtn.classList.add("is-busy");
          syncBtn.textContent = "Refreshing...";
        }

        let loaded = false;
        for (const url of candidates) {
          try {
            const res = await fetch(url, { cache: "no-store" });
            if (!res.ok) continue;
            const data = await res.json();
            const changed =
              !currentData ||
              currentData.yearlyXp !== data.yearlyXp ||
              currentData.levelXp !== data.levelXp ||
              currentData.level !== data.level ||
              currentData.updatedAt !== data.updatedAt;
            applyData(data, { pulse: manual || (Boolean(currentData) && changed) });
            loaded = true;
            break;
          } catch {
            // Try fallback static feed
          }
        }

        if (!loaded && !currentData && barsEl && !barsEl.children.length) {
          renderBars([
            { label: "Jun 1 - Jun 7", xp: 550 }, { label: "Jun 8 - Jun 14", xp: 0 },
            { label: "Jun 15 - Jun 21", xp: 1185 }, { label: "Jun 22 - Jun 28", xp: 390 },
            { label: "Jun 29 - Jul 5", xp: 900 }, { label: "Jul 6 - Jul 12", xp: 0 },
            { label: "Jul 13 - Jul 19", xp: 0 }, { label: "Jul 20 - Jul 26", xp: 0 },
            { label: "Jul 27 - Aug 2", xp: 650 }, { label: "Aug 3 - Aug 9", xp: 1170 },
            { label: "Aug 10 - Aug 16", xp: 0 }, { label: "Aug 17 - Aug 23", xp: 585 },
            { label: "Aug 24 - Aug 30", xp: 0 }, { label: "Aug 31 - Sep 6", xp: 0 },
            { label: "Sep 7 - Sep 13", xp: 1395 }, { label: "Sep 14 - Sep 20", xp: 5125 },
            { label: "Sep 21 - Sep 27", xp: 6455 }, { label: "Sep 28 - Oct 4", xp: 820 },
            { label: "Oct 5 - Oct 11", xp: 1840 }, { label: "Oct 12 - Oct 18", xp: 3360 },
            { label: "Oct 19 - Oct 25", xp: 2300 }, { label: "Oct 26 - Nov 1", xp: 1655 },
            { label: "Nov 2 - Nov 8", xp: 2030 }, { label: "Nov 9 - Nov 15", xp: 2000 },
            { label: "Nov 16 - Nov 22", xp: 3420 }, { label: "Nov 23 - Nov 29", xp: 4120 },
            { label: "Nov 30 - Dec 6", xp: 6495 }, { label: "Dec 7 - Dec 13", xp: 2720 },
          ]);
        }

        if (!loaded && !currentData && statusEl) {
          statusEl.textContent = "Telemetry temporarily unavailable";
        }

        if (syncBtn && manual) {
          syncBtn.classList.remove("is-busy");
          syncBtn.textContent = "Refresh";
        }
      };

      if (syncBtn) {
        syncBtn.addEventListener("click", () => fetchFeed({ manual: true }));
      }

      const activateWidget = () => {
        isVisible = true;
        widget.classList.add("is-ready");
        if (currentData && !hasAnimatedIntro) {
          applyData(currentData, { pulse: true });
        }
      };

      if ("IntersectionObserver" in window) {
        const htbIo = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              activateWidget();
              htbIo.unobserve(entry.target);
            });
          },
          { threshold: 0.12 }
        );
        htbIo.observe(widget);
      } else {
        activateWidget();
      }

      fetchFeed({ manual: false });
      // The feed only changes when the hourly Action commits, so poll the
      // static JSON gently instead of every 30 seconds.
      window.setInterval(() => fetchFeed({ manual: false }), 5 * 60 * 1000);
    });
  }

  // Writeup category filter bar
  document.querySelectorAll("[data-writeup-filters]").forEach((bar) => {
    const buttons = Array.from(bar.querySelectorAll("[data-filter]"));
    const grid = bar.parentElement?.querySelector(".writeup-grid");
    if (!buttons.length || !grid) return;
    const cards = Array.from(grid.querySelectorAll("[data-writeup-card]"));

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const filter = btn.getAttribute("data-filter") || "all";
        buttons.forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
        cards.forEach((card) => {
          const cats = (card.getAttribute("data-category") || "").split(/\s+/);
          const show = filter === "all" || cats.includes(filter);
          card.hidden = !show;
        });
      });
    });
  });
})();
