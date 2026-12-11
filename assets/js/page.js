// Shared behavior for secondary pages: frame defense and the mobile menu.
if (window.top !== window.self) {
  document.documentElement.style.display = "none";
  try { window.top.location = window.self.location.href; } catch { /* cross-origin */ }
}
const toggle = document.querySelector(".nav-toggle");
const list = document.getElementById("nav-list");
toggle?.addEventListener("click", () => {
  const open = list.classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(open));
});
list?.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => {
  list.classList.remove("open");
  toggle?.setAttribute("aria-expanded", "false");
}));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && list?.classList.contains("open")) {
    list.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus();
  }
});
