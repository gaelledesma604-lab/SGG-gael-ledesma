// js/reportes.js - Gráficos interactivos con Chart.js desde SQLite
let chartDona = null;
let chartBarras = null;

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
        backgroundColor: ["#6d28d9", "#8b5cf6", "#a78bfa", "#4c1d95", "#c4b5fd", "#7c3aed"]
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
        backgroundColor: ["#15803d", "#6d28d9"]
      }]
    }
  });
}
