// js/theme.js - Cambio de tema Día/Noche persistente
const THEME_KEY = "sgg_theme";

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
  aplicarTema(localStorage.getItem(THEME_KEY) || "light");
  const btn = document.getElementById("themeToggle");
  if (btn) {
    btn.addEventListener("click", () => {
      const siguiente = document.body.classList.contains("dark-mode") ? "light" : "dark";
      localStorage.setItem(THEME_KEY, siguiente);
      aplicarTema(siguiente);
    });
  }
});
