(() => {
  "use strict";

  const CONFIG = {
    youtubeChannelId: "UCQ0jtEVeJTvFT6nNr_0QjcA",
    statsJsonUrl: "./data/stats.json",
    youtubeLiveApi:
      "https://api.socialcounts.org/youtube-live-subscriber-count/UCQ0jtEVeJTvFT6nNr_0QjcA",
    // Tuỳ chọn: nếu bạn triển khai Cloudflare Worker proxy lấy followers TikTok realtime,
    // điền URL vào đây (trả về JSON: { tiktokMain: number, tiktokSecond: number })
    tiktokLiveProxyUrl: "",
    refreshIntervalMs: 30000,
    bookingEmail: "nhanlevi2009@gmail.com",
  };

  function formatCompact(num) {
    if (typeof num !== "number" || Number.isNaN(num)) return null;
    if (num >= 1_000_000) {
      return (num / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
    }
    if (num >= 10_000) {
      return (num / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
    }
    return num.toLocaleString("en-US");
  }

  function formatExact(num) {
    if (typeof num !== "number" || Number.isNaN(num)) return null;
    return num.toLocaleString("en-US");
  }

  function animateValue(el, newText) {
    if (!el || !newText || el.textContent.trim() === newText) return;
    el.classList.add("stat-updating");
    el.textContent = newText;
    window.setTimeout(() => el.classList.remove("stat-updating"), 450);
  }

  function updateStatElements(key, value, useCompact = false) {
    if (typeof value !== "number" || Number.isNaN(value)) return;
    const formatted = useCompact ? formatCompact(value) : formatExact(value);
    const exact = formatExact(value);

    document.querySelectorAll(`[data-stat="${key}"]`).forEach((el) => {
      const mode = el.getAttribute("data-format") || (useCompact ? "compact" : "exact");
      const text = mode === "compact" ? formatCompact(value) : exact;
      animateValue(el, text);
      if (exact && mode === "compact") {
        el.setAttribute("title", `${exact} (thời gian thực)`);
      }
    });
  }

  function setLiveStatus(key, isLive, labelText) {
    document.querySelectorAll(`[data-live-badge="${key}"]`).forEach((badge) => {
      badge.classList.toggle("is-live", isLive);
      if (labelText) {
        const textNode = badge.querySelector(".live-text");
        if (textNode) textNode.textContent = labelText;
      }
    });
  }

  function updateTimestamp(isoString) {
    const el = document.getElementById("statsUpdatedAt");
    if (!el || !isoString) return;
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return;
    const formatted = date.toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    el.textContent = `Đồng bộ gần nhất: ${formatted}`;
  }

  async function fetchSyncedStats() {
    try {
      const res = await fetch(`${CONFIG.statsJsonUrl}?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();

      if (data?.channels?.tiktokMain?.followers) {
        updateStatElements("tiktok-main", data.channels.tiktokMain.followers, true);
        setLiveStatus("tiktok-main", true, "SYNCED");
      }
      if (typeof data?.channels?.tiktokSecond?.followers === "number") {
        updateStatElements("tiktok-second", data.channels.tiktokSecond.followers, false);
        setLiveStatus("tiktok-second", true, "SYNCED");
      }
      if (data?.channels?.youtube?.subscribers) {
        updateStatElements("youtube-subs", data.channels.youtube.subscribers, false);
      }
      if (data?.channels?.youtube?.views) {
        updateStatElements("youtube-views", data.channels.youtube.views, true);
      }
      if (data?.updatedAt) {
        updateTimestamp(data.updatedAt);
      }
    } catch {
      // Giữ nguyên giá trị mặc định trong HTML nếu mở trực tiếp file:// hoặc mất mạng
    }
  }

  async function fetchYouTubeLive() {
    try {
      const res = await fetch(CONFIG.youtubeLiveApi, { cache: "no-store" });
      if (!res.ok) throw new Error("YT API error");
      const data = await res.json();
      const est = data?.counters?.estimation || data?.counters?.api;
      if (!est) return;

      if (typeof est.subscriberCount === "number" && est.subscriberCount > 0) {
        updateStatElements("youtube-subs", est.subscriberCount, false);
        setLiveStatus("youtube", true, "LIVE");
      }
      if (typeof est.viewCount === "number" && est.viewCount > 0) {
        updateStatElements("youtube-views", est.viewCount, true);
      }
      if (typeof est.videoCount === "number" && est.videoCount > 0) {
        updateStatElements("youtube-videos", est.videoCount, false);
      }
      updateTimestamp(new Date().toISOString());
    } catch {
      setLiveStatus("youtube", false, "YPP PARTNER");
    }
  }

  async function fetchTikTokLiveProxy() {
    if (!CONFIG.tiktokLiveProxyUrl) return;
    try {
      const res = await fetch(CONFIG.tiktokLiveProxyUrl, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.tiktokMain === "number" && data.tiktokMain > 0) {
        updateStatElements("tiktok-main", data.tiktokMain, true);
        setLiveStatus("tiktok-main", true, "LIVE");
      }
      if (typeof data.tiktokSecond === "number" && data.tiktokSecond >= 0) {
        updateStatElements("tiktok-second", data.tiktokSecond, false);
        setLiveStatus("tiktok-second", true, "LIVE");
      }
    } catch {
      // Fallback sang data/stats.json
    }
  }

  function initVideoTabs() {
    const tabButtons = document.querySelectorAll("[data-video-tab]");
    const tabPanels = document.querySelectorAll("[data-video-panel]");
    if (!tabButtons.length || !tabPanels.length) return;

    function activateTab(targetKey) {
      tabButtons.forEach((btn) => {
        const isSelected = btn.getAttribute("data-video-tab") === targetKey;
        btn.classList.toggle("active", isSelected);
        btn.setAttribute("aria-selected", String(isSelected));
      });

      tabPanels.forEach((panel) => {
        const isMatch = panel.getAttribute("data-video-panel") === targetKey;
        panel.classList.toggle("active", isMatch);
        panel.hidden = !isMatch;
      });
    }

    tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        activateTab(btn.getAttribute("data-video-tab"));
      });
    });
  }

  function initCopyEmail() {
    const copyBtn = document.getElementById("copyEmailBtn");
    if (!copyBtn) return;

    const originalText = copyBtn.textContent.trim();

    function showCopied() {
      copyBtn.textContent = "Đã sao chép ✓";
      copyBtn.classList.add("is-copied");
      window.setTimeout(() => {
        copyBtn.textContent = originalText;
        copyBtn.classList.remove("is-copied");
      }, 2200);
    }

    function fallbackCopy(text) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        showCopied();
      } catch {
        window.prompt("Sao chép email booking:", text);
      } finally {
        document.body.removeChild(textarea);
      }
    }

    copyBtn.addEventListener("click", () => {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard
          .writeText(CONFIG.bookingEmail)
          .then(showCopied)
          .catch(() => fallbackCopy(CONFIG.bookingEmail));
      } else {
        fallbackCopy(CONFIG.bookingEmail);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initVideoTabs();
    initCopyEmail();

    fetchSyncedStats();
    fetchYouTubeLive();
    fetchTikTokLiveProxy();

    window.setInterval(() => {
      if (!document.hidden) {
        fetchYouTubeLive();
        fetchTikTokLiveProxy();
      }
    }, CONFIG.refreshIntervalMs);
  });
})();
