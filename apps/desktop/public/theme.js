try {
  const t = localStorage.getItem("zl-theme");
  if (t === "dark" || t === "light") document.documentElement.dataset.theme = t;
} catch {
  document.documentElement.removeAttribute("data-theme");
}
