// js/gastos.js - CRUD de movimientos, borrado lógico, comprobantes API y balance
let usuarioActivo = null;
let idEnEdicion = null;
let idAEliminar = null;

async function subirComprobanteImgBB(file, apiKey) {
  if (!file || !apiKey) return null;
  try {
    const formData = new FormData();
    formData.append("image", file);
    const resp = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      body: formData
    });
    const json = await resp.json();
    if (json && json.success && json.data && json.data.url) {
      return json.data.url;
    }
    throw new Error("Respuesta inválida de ImgBB");
  } catch (err) {
    alert("No se pudo subir el comprobante a la API. El movimiento se guardará sin imagen.");
    return null;
  }
}

function cargarCategorias() {
  const select = document.getElementById("movCategoria");
  if (!select) return;
  const cats = queryAll("SELECT id_categoria, nombre FROM categorias ORDER BY id_categoria");
  select.innerHTML = '<option value="">Seleccioná una categoría</option>' +
    cats.map(c => `<option value="${c.id_categoria}">${c.nombre}</option>`).join("");
}

function renderizarDashboard() {
  const tbody = document.getElementById("tablaMovimientos");
  const balanceEl = document.getElementById("balanceGeneral");
  const movs = queryAll(`
    SELECT m.id_movimiento, m.tipo_movimiento, m.monto, m.fecha, m.descripcion, m.url_comprobante, c.nombre AS categoria, m.id_categoria
    FROM movimientos m
    JOIN categorias c ON m.id_categoria = c.id_categoria
    WHERE m.username = ? AND m.activo = 1
    ORDER BY m.fecha DESC, m.id_movimiento DESC
  `, [usuarioActivo]);

  let ingresos = 0;
  let egresos = 0;
  movs.forEach(m => {
    const val = Number(m.monto);
    if (!Number.isNaN(val)) {
      if (m.tipo_movimiento === "ingreso") ingresos += val;
      else egresos += val;
    }
  });

  const balance = ingresos - egresos;
  balanceEl.textContent = `Balance general: $${balance.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  if (movs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">Todavía no cargaste movimientos.</td></tr>';
  } else {
    tbody.innerHTML = movs.map(m => `
      <tr>
        <td>${m.fecha}</td>
        <td>${m.tipo_movimiento === "ingreso" ? "Ingreso" : "Egreso"}</td>
        <td>${m.categoria}</td>
        <td>${m.descripcion}</td>
        <td>$${Number(m.monto).toFixed(2)}</td>
        <td>${m.url_comprobante ? `<a href="${m.url_comprobante}" target="_blank" rel="noopener">Ver</a>` : "-"}</td>
        <td>
          <button type="button" class="secondary" onclick="prepararEdicion(${m.id_movimiento})">Editar</button>
          <button type="button" class="danger" onclick="solicitarBaja(${m.id_movimiento})">Eliminar</button>
        </td>
      </tr>
    `).join("");
  }

  if (typeof actualizarGraficos === "function") {
    actualizarGraficos(usuarioActivo);
  }
}

window.prepararEdicion = function(id) {
  const rows = queryAll("SELECT * FROM movimientos WHERE id_movimiento = ? AND username = ? AND activo = 1", [id, usuarioActivo]);
  if (rows.length === 0) return;
  const m = rows[0];
  idEnEdicion = id;
  document.getElementById("movTipo").value = m.tipo_movimiento;
  document.getElementById("movMonto").value = m.monto;
  document.getElementById("movFecha").value = m.fecha;
  document.getElementById("movCategoria").value = m.id_categoria;
  document.getElementById("movDescripcion").value = m.descripcion;
  document.getElementById("movSubmitBtn").textContent = "Guardar cambios";
  document.getElementById("movCancelEditBtn").hidden = false;
};

window.solicitarBaja = function(id) {
  idAEliminar = id;
  document.getElementById("confirmModal").showModal();
};

document.addEventListener("DOMContentLoaded", async () => {
  usuarioActivo = obtenerUsuarioActivo();
  if (!usuarioActivo) {
    window.location.href = "index.html";
    return;
  }

  document.getElementById("saludoUsuario").textContent = `Panel de ${usuarioActivo}`;
  await initDatabase();
  const configActual = obtenerConfiguracionSincronizacion(usuarioActivo);
  if (configActual) {
    document.getElementById("baasUrl").value = configActual.supabase_url;
    document.getElementById("baasKey").value = configActual.supabase_key;
    document.getElementById("baasBucket").value = configActual.bucket;
  }
  cargarCategorias();
  renderizarDashboard();

  const form = document.getElementById("movForm");
  const msg = document.getElementById("movMsg");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const tipo = document.getElementById("movTipo").value;
    const monto = parseFloat(document.getElementById("movMonto").value);
    const fecha = document.getElementById("movFecha").value;
    const idCat = parseInt(document.getElementById("movCategoria").value, 10);
    const desc = document.getElementById("movDescripcion").value.trim();
    const file = document.getElementById("movComprobante").files[0];
    const apiKey = document.getElementById("imgbbKey").value.trim();

    if (!tipo || !fecha || !idCat || !desc || Number.isNaN(monto)) {
      msg.className = "error-msg";
      msg.textContent = "Completá todos los campos.";
      return;
    }
    if (monto <= 0) {
      msg.className = "error-msg";
      msg.textContent = "El monto debe ser mayor a cero.";
      return;
    }
    const hoy = new Date().toISOString().split("T")[0];
    if (fecha > hoy) {
      msg.className = "error-msg";
      msg.textContent = "La fecha no puede ser futura.";
      return;
    }

    const urlComprobante = file ? await subirComprobanteImgBB(file, apiKey) : null;

    if (idEnEdicion !== null) {
      dbInstance.run(
        `UPDATE movimientos
         SET tipo_movimiento = ?, monto = ?, fecha = ?, id_categoria = ?, descripcion = ?, url_comprobante = COALESCE(?, url_comprobante)
         WHERE id_movimiento = ? AND username = ? AND activo = 1`,
        [tipo, monto, fecha, idCat, desc, urlComprobante, idEnEdicion, usuarioActivo]
      );
      msg.className = "success-msg";
      msg.textContent = "¡Movimiento actualizado!";
      idEnEdicion = null;
      document.getElementById("movSubmitBtn").textContent = "Agregar movimiento";
      document.getElementById("movCancelEditBtn").hidden = true;
    } else {
      dbInstance.run(
        `INSERT INTO movimientos (username, id_categoria, tipo_movimiento, monto, fecha, descripcion, url_comprobante, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [usuarioActivo, idCat, tipo, monto, fecha, desc, urlComprobante]
      );
      msg.className = "success-msg";
      msg.textContent = "¡Movimiento registrado!";
    }

    await persistirEnOPFS();
    await sincronizarSiEstaConfigurado(usuarioActivo).catch(() => {});
    form.reset();
    renderizarDashboard();
  });

  document.getElementById("movCancelEditBtn").addEventListener("click", () => {
    idEnEdicion = null;
    form.reset();
    document.getElementById("movSubmitBtn").textContent = "Agregar movimiento";
    document.getElementById("movCancelEditBtn").hidden = true;
  });

  document.getElementById("confirmDeleteBtn").addEventListener("click", async () => {
    if (idAEliminar !== null) {
      dbInstance.run("UPDATE movimientos SET activo = 0 WHERE id_movimiento = ? AND username = ?", [idAEliminar, usuarioActivo]);
      await persistirEnOPFS();
      await sincronizarSiEstaConfigurado(usuarioActivo).catch(() => {});
      idAEliminar = null;
      msg.className = "success-msg";
      msg.textContent = "Movimiento eliminado.";
      renderizarDashboard();
    }
    document.getElementById("confirmModal").close();
  });

  document.getElementById("cancelDeleteBtn").addEventListener("click", () => {
    idAEliminar = null;
    document.getElementById("confirmModal").close();
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    cerrarSesion().finally(() => {
      window.location.href = "index.html";
    });
  });

  // Cambio de contraseña desde panel
  const cambioForm = document.getElementById("cambioPassForm");
  if (cambioForm) {
    vincularChecklistClave("newPassDash", "newPassDashRepeat", "cambioPassBtn");
    cambioForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const cMsg = document.getElementById("cambioPassMsg");
      const nueva = document.getElementById("newPassDash").value;
      const rep = document.getElementById("newPassDashRepeat").value;
      if (nueva !== rep) {
        cMsg.className = "error-msg";
        cMsg.textContent = "Las contraseñas no coinciden.";
        return;
      }
      const rows = queryAll("SELECT password_hash FROM usuarios WHERE username = ?", [usuarioActivo]);
      const hashNuevo = await sha256(nueva);
      if (rows[0].password_hash === hashNuevo) {
        cMsg.className = "error-msg";
        cMsg.textContent = "La nueva contraseña no puede ser igual a la actual.";
        return;
      }
      dbInstance.run("UPDATE usuarios SET password_hash = ? WHERE username = ?", [hashNuevo, usuarioActivo]);
      await persistirEnOPFS();
      await sincronizarSiEstaConfigurado(usuarioActivo).catch(() => {});
      cMsg.className = "success-msg";
      cMsg.textContent = "¡Contraseña actualizada!";
      cambioForm.reset();
    });
  }

  // Respaldo y restauración BaaS
  document.getElementById("backupUpBtn").addEventListener("click", async () => {
    const bMsg = document.getElementById("backupMsg");
    try {
      await guardarConfiguracionSincronizacion(
        document.getElementById("baasUrl").value.trim(),
        document.getElementById("baasKey").value.trim(),
        document.getElementById("baasBucket").value.trim() || "respaldos-sgg",
        usuarioActivo
      );
      await subirRespaldoNube(
        document.getElementById("baasUrl").value.trim(),
        document.getElementById("baasKey").value.trim(),
        document.getElementById("baasBucket").value.trim() || "respaldos-sgg",
        usuarioActivo
      );
      bMsg.className = "success-msg";
      bMsg.textContent = "Respaldo subido a la nube correctamente.";
    } catch (err) {
      bMsg.className = "error-msg";
      bMsg.textContent = err.message;
    }
  });

  document.getElementById("backupDownBtn").addEventListener("click", async () => {
    const bMsg = document.getElementById("backupMsg");
    try {
      await guardarConfiguracionSincronizacion(
        document.getElementById("baasUrl").value.trim(),
        document.getElementById("baasKey").value.trim(),
        document.getElementById("baasBucket").value.trim() || "respaldos-sgg",
        usuarioActivo
      );
      await restaurarRespaldoNube(
        document.getElementById("baasUrl").value.trim(),
        document.getElementById("baasKey").value.trim(),
        document.getElementById("baasBucket").value.trim() || "respaldos-sgg",
        usuarioActivo
      );
      await guardarConfiguracionSincronizacion(
        document.getElementById("baasUrl").value.trim(),
        document.getElementById("baasKey").value.trim(),
        document.getElementById("baasBucket").value.trim() || "respaldos-sgg",
        usuarioActivo
      );
      cargarCategorias();
      renderizarDashboard();
      bMsg.className = "success-msg";
      bMsg.textContent = "Respaldo restaurado en OPFS.";
    } catch (err) {
      bMsg.className = "error-msg";
      bMsg.textContent = err.message;
    }
  });
});
