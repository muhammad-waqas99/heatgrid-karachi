(() => {
  const routes = [
    ["City map", "/"],
    ["Plan trip", "/trip"],
    ["Cleanups", "/cleanups"],
    ["New report", "/reports/new"],
    ["My activity", "/my-activity"],
    ["Operator", "/operator"],
    ["City operations", "/admin"],
    ["Safety", "/safety"],
    ["Sign in", "/login"],
    ["Sign up", "/signup"],
  ];
  const menu = document.querySelector(".live-app-links");
  const trigger = menu.querySelector(".app-launcher");
  const panel = menu.querySelector("[role=navigation]");
  const translations = [
    "Shehar ka naqsha",
    "Safar banayein",
    "Safai",
    "Nayi report",
    "Meri sargarmiyan",
    "Camp nigran",
    "Shehri intizam",
    "Hifazat",
    "Dakhil hon",
    "Khata banayein",
  ];
  const links = routes.map(([, path]) => {
    const link = document.createElement("a");
    link.href = path;
    link.target = "_top";
    panel.append(link);
    return link;
  });
  function translate() {
    const urdu = document.documentElement.lang === "ur-Latn";
    document.documentElement.dir = "ltr";
    trigger.textContent = urdu ? "HeatGrid kholein" : "Open HeatGrid app";
    panel.setAttribute("aria-label", urdu ? "HeatGrid ke safhay" : "HeatGrid pages");
    links.forEach((link, i) => (link.textContent = urdu ? translations[i] : routes[i][0]));
    const reset = document.querySelector("#reset");
    reset.title = urdu ? "Model wapas karein" : "Reset model";
    reset.setAttribute("aria-label", reset.title);
    document
      .querySelector("#navigation")
      .setAttribute("aria-label", urdu ? "Kahani ke hissay" : "Project sections");
    document.dispatchEvent(new Event("story-language"));
  }
  translate();
  new MutationObserver(translate).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });
  function close(restore = false) {
    menu.removeAttribute("open");
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restore) trigger.focus();
  }
  function fit() {
    const viewport = window.visualViewport;
    const bottom = (viewport?.offsetTop || 0) + (viewport?.height || innerHeight);
    const rect = trigger.getBoundingClientRect();
    const header = document.querySelector("header").getBoundingClientRect();
    const above = rect.top - Math.max(header.bottom, viewport?.offsetTop || 0);
    const below = bottom - rect.bottom;
    panel.style.maxHeight = Math.max(44, Math.max(above, below) - 20) + "px";
    panel.style.bottom = above >= below ? "calc(100% + 8px)" : "auto";
    panel.style.transformOrigin = above >= below ? "bottom left" : "top left";
    panel.style.top = above >= below ? "auto" : "calc(100% + 8px)";
  }
  trigger.addEventListener("click", () => {
    if (!panel.hidden) return close();
    menu.setAttribute("open", "");
    trigger.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    fit();
    panel.scrollTop = 0;
  });
  menu.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget) && !e.relatedTarget.closest("#lang,#theme"))
      close();
  });
  const resize = () => {
    if (!panel.hidden) fit();
  };
  window.addEventListener("resize", resize);
  window.visualViewport?.addEventListener("resize", resize);
  document.addEventListener("keydown", (e) => {
    if (!panel.hidden && e.key === "Escape") {
      close(true);
      e.preventDefault();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!panel.hidden && !menu.contains(e.target) && !e.target.closest("#lang,#theme")) close();
  });
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      if (!button) return;
      const section = location.hash.slice(1) || "overview";
      let path;
      if (button.id === "involve") path = "/cleanups";
      if (button.id === "inspect" || button.id === "follow") {
        path =
          {
            overview: "/",
            water: "/trip",
            report: "/reports/new",
            cleanup: "/cleanups",
            impact: "/my-activity",
          }[section] || "/";
      }
      if (button.id === "continue" && section === "impact") path = "/cleanups";
      if (path) {
        event.preventDefault();
        event.stopImmediatePropagation();
        window.top.location.href = path;
      }
    },
    true,
  );
})();
