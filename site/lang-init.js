(function () {
  "use strict";

  // Keep shared URLs stable. Only an explicit language query overrides the path.
  const url = new URL(window.location.href);
  const lang = (url.searchParams.get("lang") || "").trim().toLowerCase().match(/^(en|zh)\b/)?.[1];
  if (!lang) return;
  url.searchParams.delete("lang");

  if (document.documentElement.dataset.staticLang !== lang) {
    const tag = lang === "zh" ? "zh-Hans" : "en";
    const peer = document.querySelector(`link[rel="alternate"][hreflang="${tag}"]`);
    if (peer) {
      const path = new URL(peer.href).pathname;
      if (path !== url.pathname) {
        url.pathname = path;
        window.location.replace(url.href);
        return;
      }
    }
  }
  window.history.replaceState(window.history.state, "", url.href);
})();
