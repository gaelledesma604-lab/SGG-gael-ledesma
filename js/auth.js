// js/auth.js - Login, Registro, Recuperación y Reglas de Seguridad
let intentosFallidos = 0;
let bloqueadoHasta = 0;

function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const ocultar = input.type === "text";
  input.type = ocultar ? "password" : "text";
  btn.textContent = ocultar ? "Ver" : "Ocultar";
}

function evaluarRequisitosClave(clave) {
  return {
    len: clave.length >= 8,
    mayus: /[A-Z]/.test(clave),
    minus: /[a-z]/.test(clave),
    num: /[0-9]/.test(clave),
    esp: /[^A-Za-z0-9]/.test(clave)
  };
}

function vincularChecklistClave(passInputId, repeatInputId, submitBtnId) {
  const passInput = document.getElementById(passInputId);
  const repeatInput = document.getElementById(repeatInputId);
  const submitBtn = document.getElementById(submitBtnId);
  if (!passInput || !submitBtn) return;

  const actualizar = () => {
    const reqs = evaluarRequisitosClave(passInput.value);
    const mapa = {
      "req-len": reqs.len,
      "req-mayus": reqs.mayus,
      "req-minus": reqs.minus,
      "req-num": reqs.num,
      "req-esp": reqs.esp
    };
    let todoOk = true;
    for (const [id, ok] of Object.entries(mapa)) {
      const el = document.getElementById(id);
      if (el) {
        el.className = ok ? "req-ok" : "req-fail";
        el.textContent = (ok ? "✓ " : "✗ ") + el.dataset.label;
      }
      if (!ok) todoOk = false;
    }
    const coincide = repeatInput ? (passInput.value === repeatInput.value && passInput.value.length > 0) : true;
    submitBtn.disabled = !(todoOk && coincide);
  };

  passInput.addEventListener("input", actualizar);
  if (repeatInput) repeatInput.addEventListener("input", actualizar);
  actualizar();
}

function esMayorDe14(fechaStr) {
  const nac = new Date(fechaStr + "T00:00:00");
  const hoy = new Date();
  let edad = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
  return edad >= 14;
}

document.addEventListener("DOMContentLoaded", async () => {
  await initDatabase();

  // LOGIN
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("loginMsg");
      const btn = document.getElementById("loginBtn");
      const ahora = Date.now();
      if (ahora < bloqueadoHasta) {
        const seg = Math.ceil((bloqueadoHasta - ahora) / 1000);
        msg.className = "error-msg";
        msg.textContent = `Demasiados intentos. Esperá ${seg} segundos.`;
        return;
      }

      const user = document.getElementById("loginUser").value.trim();
      const pass = document.getElementById("loginPass").value;
      if (!user || !pass) {
        msg.className = "error-msg";
        msg.textContent = "Por favor, completá todos los campos.";
        return;
      }

      const rows = queryAll("SELECT * FROM usuarios WHERE username = ? OR email = ?", [user, user]);
      if (rows.length === 0) {
        msg.className = "error-msg";
        msg.textContent = "Usuario no registrado.";
        return;
      }

      const hash = await sha256(pass);
      if (rows[0].password_hash !== hash) {
        intentosFallidos++;
        if (intentosFallidos >= 3) {
          bloqueadoHasta = Date.now() + 30000;
          btn.disabled = true;
          msg.className = "error-msg";
          msg.textContent = "Bloqueado por 30 segundos tras 3 intentos fallidos.";
          setTimeout(() => {
            intentosFallidos = 0;
            btn.disabled = false;
            msg.textContent = "";
          }, 30000);
        } else {
          msg.className = "error-msg";
          msg.textContent = `Contraseña incorrecta. Intento ${intentosFallidos}/3.`;
        }
        return;
      }

      const baasUrl = document.getElementById("baasUrlLogin")?.value.trim();
      const baasKey = document.getElementById("baasKeyLogin")?.value.trim();
      const baasBucket = document.getElementById("baasBucketLogin")?.value.trim() || "respaldos-sgg";

      const configGuardada = obtenerConfiguracionSincronizacion(rows[0].username);
      const configActiva = baasUrl && baasKey
        ? { supabase_url: baasUrl, supabase_key: baasKey, bucket: baasBucket }
        : configGuardada;

      if (configActiva) {
        try {
          if (baasUrl && baasKey) {
            await guardarConfiguracionSincronizacion(
              configActiva.supabase_url,
              configActiva.supabase_key,
              configActiva.bucket,
              rows[0].username
            );
          }
          await restaurarRespaldoNube(
            configActiva.supabase_url,
            configActiva.supabase_key,
            configActiva.bucket,
            rows[0].username
          );
          await guardarConfiguracionSincronizacion(
            configActiva.supabase_url,
            configActiva.supabase_key,
            configActiva.bucket,
            rows[0].username
          );
          msg.textContent = "Respaldo descargado. Comprobando credenciales...";
        } catch (_) {
          msg.textContent = "Sin respaldo remoto disponible. Se usará la copia local.";
        }

        const usuarioRemoto = queryAll(
          "SELECT password_hash FROM usuarios WHERE username = ?",
          [rows[0].username]
        );
        if (usuarioRemoto.length > 0 && usuarioRemoto[0].password_hash !== hash) {
          intentosFallidos++;
          msg.className = "error-msg";
          msg.textContent = "Contraseña incorrecta.";
          return;
        }
      }

      await crearSesion(rows[0].username);
      msg.className = "success-msg";
      msg.textContent = `Bienvenido, ${rows[0].username}`;
      window.location.href = "dashboard.html";
    });
  }

  // REGISTRO
  const regForm = document.getElementById("registroForm");
  if (regForm) {
    vincularChecklistClave("regPass", "regPassRepeat", "regBtn");
    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("regMsg");
      const nombre = document.getElementById("regNombre").value.trim();
      const apellido = document.getElementById("regApellido").value.trim();
      const fechaNac = document.getElementById("regFechaNac").value;
      const email = document.getElementById("regEmail").value.trim();
      const username = document.getElementById("regUser").value.trim();
      const pass = document.getElementById("regPass").value;
      const repeat = document.getElementById("regPassRepeat").value;

      const soloLetras = /^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+$/;
      const emailRegex = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

      if (!soloLetras.test(nombre) || !soloLetras.test(apellido)) {
        msg.className = "error-msg";
        msg.textContent = "Nombre y apellido solo pueden contener letras.";
        return;
      }
      if (!fechaNac || !esMayorDe14(fechaNac)) {
        msg.className = "error-msg";
        msg.textContent = "Debés tener al menos 14 años para registrarte.";
        return;
      }
      if (!emailRegex.test(email)) {
        msg.className = "error-msg";
        msg.textContent = "Ingresá un correo electrónico válido.";
        return;
      }
      if (pass !== repeat) {
        msg.className = "error-msg";
        msg.textContent = "Las contraseñas no coinciden.";
        return;
      }

      const existe = queryAll("SELECT username FROM usuarios WHERE username = ? OR email = ?", [username, email]);
      if (existe.length > 0) {
        msg.className = "error-msg";
        msg.textContent = "El usuario o correo ya está registrado.";
        return;
      }

      const hash = await sha256(pass);
      dbInstance.run(
        "INSERT INTO usuarios (username, email, password_hash, nombre, apellido, fecha_nacimiento) VALUES (?, ?, ?, ?, ?, ?)",
        [username, email, hash, nombre, apellido, fechaNac]
      );
      await persistirEnOPFS();
      msg.className = "success-msg";
      msg.textContent = "¡Registro exitoso! Redirigiendo al login...";
      setTimeout(() => { window.location.href = "index.html"; }, 1200);
    });
  }

  // RECUPERAR CONTRASEÑA
  const recForm = document.getElementById("recuperarForm");
  if (recForm) {
    vincularChecklistClave("recPass", "recPassRepeat", "recBtn");
    recForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("recMsg");
      const username = document.getElementById("recUser").value.trim();
      const fechaNac = document.getElementById("recFechaNac").value;
      const pass = document.getElementById("recPass").value;
      const repeat = document.getElementById("recPassRepeat").value;

      const rows = queryAll("SELECT * FROM usuarios WHERE username = ? AND fecha_nacimiento = ?", [username, fechaNac]);
      if (rows.length === 0) {
        msg.className = "error-msg";
        msg.textContent = "Los datos no coinciden con ningún usuario registrado.";
        return;
      }
      if (pass !== repeat) {
        msg.className = "error-msg";
        msg.textContent = "Las contraseñas no coinciden.";
        return;
      }
      const nuevoHash = await sha256(pass);
      if (nuevoHash === rows[0].password_hash) {
        msg.className = "error-msg";
        msg.textContent = "La nueva contraseña no puede ser igual a la actual.";
        return;
      }
      dbInstance.run("UPDATE usuarios SET password_hash = ? WHERE username = ?", [nuevoHash, username]);
      await persistirEnOPFS();
      msg.className = "success-msg";
      msg.textContent = "¡Contraseña actualizada! Ya podés iniciar sesión.";
      setTimeout(() => { window.location.href = "index.html"; }, 1200);
    });
  }
});
