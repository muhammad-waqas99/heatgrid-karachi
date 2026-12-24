(() => {
  const routes = [
    ["City map", "/"], ["Plan trip", "/trip"], ["Cleanups", "/cleanups"],
    ["New report", "/reports/new"], ["My activity", "/my-activity"],
    ["Operator", "/operator"], ["City operations", "/admin"],
    ["Safety", "/safety"], ["Sign in", "/login"], ["Sign up", "/signup"]
  ];
  const menu = document.createElement("details");
  menu.className = "live-app-links";
  const summary = document.createElement("summary");
  summary.textContent = "Open HeatGrid app";
  menu.append(summary);
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Live HeatGrid routes");
  for (const [label, path] of routes) {
    const link = document.createElement("a");
    link.textContent = label;
    link.href = path;
    link.target = "_top";
    nav.append(link);
  }
  menu.append(nav);
  document.body.append(menu);
  const style = document.createElement("style");
  style.textContent = ".live-app-links{position:fixed;right:16px;bottom:80px;z-index:9999;max-width:calc(100vw - 32px);background:#202329;color:#fff;border:1px solid #667085;border-radius:14px;padding:12px 16px;box-shadow:0 8px 30px #0004;font:14px system-ui}.live-app-links summary{cursor:pointer;font-weight:600}.live-app-links nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.live-app-links a{color:#a5e7f1;padding:6px;border-radius:6px}.live-app-links a:focus-visible{outline:2px solid #fff}[data-theme=light] .live-app-links{background:#fff;color:#17191d}[data-theme=light] .live-app-links a{color:#005c6a}";
  document.head.append(style);
  document.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button) return;
    const section = location.hash.slice(1) || "overview";
    let path;
    if (button.id === "involve") path = "/cleanups";
    if (button.id === "inspect" || button.id === "follow") {
      path = { overview: "/", water: "/trip", report: "/reports/new", cleanup: "/cleanups", impact: "/my-activity" }[section] || "/";
    }
    if (button.id === "continue" && section === "impact") path = "/cleanups";
    if (path) {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.top.location.href = path;
    }
  }, true);
})();
