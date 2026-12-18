// js/reportes.js - Gráficos interactivos con Chart.js desde SQLite
let chartDona = null;
let chartBarras = null;

const coloresCategoria = {
  alimentacion: "#f59e0b",
  transporte: "#2563eb",
  servicios: "#7c3aed",
  ocio: "#ec4899",
  salud: "#10b981",
  "salario / ingreso": "#15803d",
  otros: "#64748b"
};

const paletaCategorias = [
  "#f59e0b", "#2563eb", "#ec4899", "#10b981", "#7c3aed",
  "#ef4444", "#06b6d4", "#84cc16", "#f97316", "#14b8a6",
  "#8b5cf6", "#64748b"
];

function normalizarCategoria(nombre) {
  return String(nombre)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function colorCategoria(nombre, indice) {
  const nombreNormalizado = normalizarCategoria(nombre);
  if (coloresCategoria[nombreNormalizado]) return coloresCategoria[nombreNormalizado];
  return paletaCategorias[indice % paletaCategorias.length];
}

function actualizarGraficos(username) {
  const ctxDona = document.getElementById("chartCategorias");
  const ctxBarras = document.getElementById("chartBalance");
  if (!ctxDona || !ctxBarras || typeof Chart === "undefined") return;

  const porCategoria = queryAll(`
    SELECT c.nombre AS categoria, SUM(m.monto) AS total
    FROM movimientos m
    JOIN categorias c ON m.id_categoria = c.id_categoria
    WHERE m.username = ? AND m.activo = 1 AND m.tipo_movimiento = 'egreso'
    GROUP BY c.nombre
  `, [username]);

  const porTipo = queryAll(`
    SELECT tipo_movimiento, SUM(monto) AS total
    FROM movimientos
    WHERE username = ? AND activo = 1
    GROUP BY tipo_movimiento
  `, [username]);

  let totalIngresos = 0;
  let totalEgresos = 0;
  porTipo.forEach(r => {
    if (r.tipo_movimiento === "ingreso") totalIngresos = Number(r.total) || 0;
    if (r.tipo_movimiento === "egreso") totalEgresos = Number(r.total) || 0;
  });

  if (chartDona) chartDona.destroy();
  chartDona = new Chart(ctxDona, {
    type: "doughnut",
    data: {
      labels: porCategoria.length ? porCategoria.map(r => r.categoria) : ["Sin egresos"],
      datasets: [{
        data: porCategoria.length ? porCategoria.map(r => Number(r.total)) : [1],
        backgroundColor: porCategoria.length
          ? porCategoria.map((r, indice) => colorCategoria(r.categoria, indice))
          : ["#cbd5e1"],
        borderColor: "#ffffff",
        borderWidth: 2
      }]
    }
  });

  if (chartBarras) chartBarras.destroy();
  chartBarras = new Chart(ctxBarras, {
    type: "bar",
    data: {
      labels: ["Ingresos", "Egresos"],
      datasets: [{
        label: "Monto ($)",
        data: [totalIngresos, totalEgresos],
        backgroundColor: ["#15803d", "#ef4444"]
      }]
    }
  });
}
