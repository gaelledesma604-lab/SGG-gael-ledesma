function aplicarTema(tema) {
  const oscuro = tema === "dark";
  document.body.classList.toggle("dark-mode", oscuro);
  const btn = document.getElementById("themeToggle");
  if (btn) {
    btn.setAttribute("aria-pressed", String(oscuro));
    btn.textContent = oscuro ? "Modo Día" : "Modo Noche";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  aplicarTema(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const btn = document.getElementById("themeToggle");
  if (btn) {
    btn.addEventListener("click", () => {
      const siguiente = document.body.classList.contains("dark-mode") ? "light" : "dark";
      aplicarTema(siguiente);
    });
  }
});
