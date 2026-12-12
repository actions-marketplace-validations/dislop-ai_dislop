(function () {
  "use strict";

  var html = document.documentElement;
  var lang = html.getAttribute("data-static-lang") === "zh" ? "zh" : "en";
  var themeToggle = document.getElementById("theme-toggle");

  function getSavedTheme() {
    try {
      return window.localStorage.getItem("dislop-theme");
    } catch (_) {
      return null;
    }
  }

  function saveTheme(theme) {
    try {
      window.localStorage.setItem("dislop-theme", theme);
    } catch (_) {
      // Ignore storage failures
    }
  }

  function applyTheme(theme) {
    html.setAttribute("data-theme", theme);
    if (themeToggle) {
      if (lang === "en") {
        themeToggle.textContent = theme === "dark" ? "Light" : "Dark";
      } else {
        themeToggle.textContent = theme === "dark" ? "浅色" : "深色";
      }
    }
  }

  var initialTheme = getSavedTheme();
  if (!initialTheme && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    initialTheme = "dark";
  }
  applyTheme(initialTheme === "dark" ? "dark" : "light");

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
      saveTheme(next);
      applyTheme(next);
    });
  }

  document.querySelectorAll("[data-lang-switch]").forEach(function (el) {
    var baseHref = el.getAttribute("href") || "";
    function buildStatefulHref() {
      if (!baseHref) return baseHref;
      try {
        var target = el.getAttribute("data-lang-switch");
        var u = new URL(baseHref, window.location.href);
        var curParams = new URLSearchParams(window.location.search || "");
        if (curParams.has("lang") && (target === "en" || target === "zh")) {
          curParams.set("lang", target);
        }
        var qs = curParams.toString();
        u.search = qs ? "?" + qs : "";
        if (window.location.hash) {
          u.hash = window.location.hash;
        }
        return u.pathname + u.search + u.hash;
      } catch (_) {
        return baseHref;
      }
    }
    function syncHref() {
      var nextHref = buildStatefulHref();
      if (nextHref) el.setAttribute("href", nextHref);
    }
    function persistTarget() {
      syncHref();
      var target = el.getAttribute("data-lang-switch");
      if (target === "en" || target === "zh") {
        try {
          window.localStorage.setItem("dislop-lang", target);
        } catch (_) {
          // Ignore storage failures
        }
      }
    }
    syncHref();
    window.addEventListener("hashchange", syncHref);
    el.addEventListener("click", persistTarget);
    el.addEventListener("auxclick", persistTarget);
  });

  function hasSignedInHint() {
    try {
      if (/(?:^|;\s*)dslp_hint=1(?:;|$)/.test(document.cookie || "")) return true;
      var saved = window.localStorage.getItem("dislop_cloud_account_v1");
      if (saved && JSON.parse(saved).token) return true;
    } catch (_) {
      // Ignore cookie or storage access errors
    }
    return false;
  }

  if (hasSignedInHint()) {
    document.querySelectorAll("[data-static-acct]").forEach(function (el) {
      el.classList.add("is-signed-in");
      el.textContent = lang === "en" ? "Account" : "账号";
    });
  }

  function fallbackCopyText(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  function flashCopied(btn, orig) {
    btn.textContent = lang === "en" ? "Copied" : "已复制";
    window.setTimeout(function () {
      btn.textContent = orig;
    }, 1600);
  }

  function copyWithFeedback(btn, text) {
    if (!text) return;
    var orig = btn.textContent;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(
        function () {
          flashCopied(btn, orig);
        },
        function () {
          if (fallbackCopyText(text)) flashCopied(btn, orig);
        }
      );
      return;
    }
    if (fallbackCopyText(text)) flashCopied(btn, orig);
  }

  document.querySelectorAll("[data-copy-target]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var targetId = btn.getAttribute("data-copy-target");
      var target = targetId ? document.getElementById(targetId) : null;
      if (target) copyWithFeedback(btn, target.textContent || "");
    });
  });

  document.querySelectorAll("[data-copy-text]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      copyWithFeedback(btn, btn.getAttribute("data-copy-text") || "");
    });
  });
})();
