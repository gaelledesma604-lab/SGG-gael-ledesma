// js/db.js - SQLite en WebAssembly (sql.js) + OPFS + Respaldo BaaS
const DB_FILE_NAME = "sgg_database.sqlite";
let dbInstance = null;

async function sha256(texto) {
  const data = new TextEncoder().encode(texto);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function getOpfsFileHandle(create = true) {
  const root = await navigator.storage.getDirectory();
  return await root.getFileHandle(DB_FILE_NAME, { create });
}

async function persistirEnOPFS() {
  if (!dbInstance) return;
  const data = dbInstance.export();
  const handle = await getOpfsFileHandle(true);
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
}

function crearEsquema() {
  dbInstance.run(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS usuarios (
      username TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nombre TEXT NOT NULL,
      apellido TEXT NOT NULL,
      fecha_nacimiento TEXT NOT NULL,
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS categorias (
      id_categoria INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS movimientos (
      id_movimiento INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      id_categoria INTEGER NOT NULL,
      tipo_movimiento TEXT NOT NULL CHECK(tipo_movimiento IN ('ingreso', 'egreso')),
      monto REAL NOT NULL CHECK(monto > 0),
      fecha TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      url_comprobante TEXT DEFAULT NULL,
      activo INTEGER DEFAULT 1,
      creado_en TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (username) REFERENCES usuarios(username),
      FOREIGN KEY (id_categoria) REFERENCES categorias(id_categoria)
    );
    CREATE TABLE IF NOT EXISTS configuracion_sincronizacion (
      username TEXT PRIMARY KEY,
      supabase_url TEXT NOT NULL,
      supabase_key TEXT NOT NULL,
      bucket TEXT NOT NULL,
      actualizado_en TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sesion_activa (
      clave INTEGER PRIMARY KEY CHECK(clave = 1),
      username TEXT,
      activa INTEGER DEFAULT 1
    );
  `);
}

async function initDatabase() {
  if (dbInstance) return dbInstance;
  const SQL = await initSqlJs({
    locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
  });

  let loadedFromOpfs = false;
  try {
    const handle = await getOpfsFileHandle(false);
    const file = await handle.getFile();
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > 0) {
      dbInstance = new SQL.Database(new Uint8Array(buffer));
      loadedFromOpfs = true;
    }
  } catch (_) {
    loadedFromOpfs = false;
  }

  if (!loadedFromOpfs) {
    dbInstance = new SQL.Database();
  }

  crearEsquema();

  const cats = ["Alimentación", "Transporte", "Servicios", "Ocio", "Salud", "Salario / Ingreso", "Otros"];
  const stmtCat = dbInstance.prepare("INSERT OR IGNORE INTO categorias (nombre) VALUES (?)");
  cats.forEach(c => stmtCat.run([c]));
  stmtCat.free();

  // Usuarios predeterminados de prueba
  const passDefault = await sha256("Admin123!");
  const passUser = await sha256("Gael2026!");
  dbInstance.run(
    `INSERT OR IGNORE INTO usuarios (username, email, password_hash, nombre, apellido, fecha_nacimiento)
     VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
    [
      "admin", "admin@sgg.com", passDefault, "Admin", "Sistema", "1995-01-01",
      "gael", "gael@sgg.com", passUser, "Gael", "Ledesma", "2009-12-05"
    ]
  );

  await persistirEnOPFS();
  return dbInstance;
}

function queryAll(sql, params = []) {
  const stmt = dbInstance.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

async function subirRespaldoNube(supabaseUrl, supabaseKey, bucket, username) {
  const data = dbInstance.export();
  const blob = new Blob([data], { type: "application/x-sqlite3" });
  const endpoint = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${bucket}/${username}.sqlite`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${supabaseKey}`,
      "apikey": supabaseKey,
      "x-upsert": "true",
      "Content-Type": "application/x-sqlite3"
    },
    body: blob
  });
  if (!resp.ok) throw new Error("Error al subir respaldo a BaaS");
}

async function restaurarRespaldoNube(supabaseUrl, supabaseKey, bucket, username) {
  const endpoint = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${bucket}/${username}.sqlite`;
  const resp = await fetch(endpoint, {
    headers: {
      "Authorization": `Bearer ${supabaseKey}`,
      "apikey": supabaseKey
    }
  });
  if (!resp.ok) throw new Error("No se encontró respaldo remoto");
  const buffer = await resp.arrayBuffer();
  if (buffer.byteLength === 0) throw new Error("Archivo remoto vacío");
  const SQL = await initSqlJs({
    locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
  });
  dbInstance = new SQL.Database(new Uint8Array(buffer));
  crearEsquema();
  await persistirEnOPFS();
}

async function guardarConfiguracionSincronizacion(supabaseUrl, supabaseKey, bucket, username) {
  dbInstance.run(`
    INSERT INTO configuracion_sincronizacion
      (username, supabase_url, supabase_key, bucket, actualizado_en)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(username) DO UPDATE SET
      supabase_url = excluded.supabase_url,
      supabase_key = excluded.supabase_key,
      bucket = excluded.bucket,
      actualizado_en = CURRENT_TIMESTAMP
  `, [username, supabaseUrl.replace(/\/$/, ""), supabaseKey, bucket]);
  await persistirEnOPFS();
}

function obtenerConfiguracionSincronizacion(username) {
  const rows = queryAll(
    "SELECT supabase_url, supabase_key, bucket FROM configuracion_sincronizacion WHERE username = ?",
    [username]
  );
  return rows[0] || null;
}

async function sincronizarSiEstaConfigurado(username) {
  const config = obtenerConfiguracionSincronizacion(username);
  if (!config) return false;
  await subirRespaldoNube(config.supabase_url, config.supabase_key, config.bucket, username);
  return true;
}

async function crearSesion(username) {
  dbInstance.run(
    "INSERT INTO sesion_activa (clave, username, activa) VALUES (1, ?, 1) ON CONFLICT(clave) DO UPDATE SET username = excluded.username, activa = 1",
    [username]
  );
  await persistirEnOPFS();
}

async function cerrarSesion() {
  dbInstance.run("UPDATE sesion_activa SET activa = 0 WHERE clave = 1");
  await persistirEnOPFS();
}

function obtenerUsuarioActivo() {
  const rows = queryAll(
    "SELECT username FROM sesion_activa WHERE clave = 1 AND activa = 1 AND username IS NOT NULL"
  );
  return rows.length ? rows[0].username : null;
}
