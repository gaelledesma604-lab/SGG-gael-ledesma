# Especificacion Tecnica y Trazabilidad E2E

## Alcance

SGG es una aplicacion web para gestionar ingresos y egresos mediante SQLite ejecutado en WebAssembly. La base se persiste en OPFS y puede sincronizarse con Supabase Storage.

## Requerimientos funcionales

| RF | Requerimiento |
|---|---|
| RF-01 | Registrar, editar y consultar usuarios y movimientos mediante SQL. |
| RF-02 | Distinguir ingresos y egresos y calcular el balance activo. |
| RF-03 | Aplicar borrado logico con `activo = 0`; no usar borrado fisico. |
| RF-04 | Adjuntar opcionalmente un comprobante mediante ImgBB usando `FormData`. |
| RF-05 | Persistir el archivo SQLite exclusivamente en OPFS. |
| RF-06 | Subir y restaurar el SQLite mediante Supabase Storage. |
| RF-07 | Restaurar automaticamente un respaldo configurado al iniciar sesion. |
| RF-08 | Mostrar una distribucion por categoria y una comparativa ingreso-egreso. |

## Casos de uso

### CU-01 Registrar movimiento

- Actor principal: Usuario autenticado.
- Precondiciones: Existe una sesion activa y la tabla de categorias esta cargada.
- Flujo principal: Completar datos, subir comprobante opcional, ejecutar `INSERT` y persistir en OPFS.
- Flujos alternativos: API rechazada o red indisponible; registrar con `url_comprobante = NULL`.
- Postcondiciones: Movimiento activo disponible y balance recalculado.

### CU-02 Eliminar movimiento

- Actor principal: Usuario autenticado.
- Precondiciones: El movimiento pertenece al usuario y esta activo.
- Flujo principal: Confirmar la baja y ejecutar `UPDATE movimientos SET activo = 0`.
- Flujos alternativos: Cancelar desde el dialogo.
- Postcondiciones: El movimiento permanece auditable, no aparece en vistas ni reportes.

### CU-03 Sincronizar respaldo

- Actor principal: Usuario autenticado.
- Precondiciones: URL, anon key y bucket de Supabase configurados.
- Flujo principal: Exportar SQLite, subirlo al bucket y permitir su restauracion.
- Flujos alternativos: Sin red o credenciales invalidas; continuar con la copia OPFS local.
- Postcondiciones: OPFS y nube contienen la ultima copia disponible.

### CU-04 Restaurar al iniciar sesion

- Actor principal: Usuario autenticado.
- Precondiciones: Existe una configuracion local guardada desde la seccion de respaldo del panel.
- Flujo principal: Descargar `<username>.sqlite`, cargarlo en sql.js y persistirlo en OPFS.
- Flujos alternativos: Sin respaldo remoto; usar OPFS.
- Postcondiciones: La sesion usa la copia remota disponible.

## Matriz RF-CU-CP

| RF | CU | Casos de prueba |
|---|---|---|
| RF-01 | CU-01 | CP-01.1 datos validos; CP-01.2 datos invalidos |
| RF-02 | CU-01 | CP-02.1 balance ingreso-egreso; CP-02.2 movimiento inactivo excluido |
| RF-03 | CU-02 | CP-03.1 baja logica; CP-03.2 registro permanece en SQLite |
| RF-04 | CU-01 | CP-04.1 ImgBB exitoso; CP-04.2 API falla; CP-04.3 sin archivo |
| RF-05 | CU-01 | CP-05.1 recarga conserva datos; CP-05.2 archivo existe en OPFS |
| RF-06 | CU-03 | CP-06.1 subida; CP-06.2 restauracion; CP-06.3 credenciales invalidas |
| RF-07 | CU-04 | CP-07.1 dispositivo nuevo; CP-07.2 respaldo ausente |
| RF-08 | CU-01 | CP-08.1 agregacion egresos; CP-08.2 comparacion ingreso-egreso |

## Criterios de prueba

- Caja negra: completar formularios, eliminar movimientos y validar balances y graficos.
- Caja blanca: inspeccionar en DevTools Application > Origin Private File System y ejecutar consultas SQLite desde consola mediante el contexto de la pagina.
- Integridad: no debe existir ningun `DELETE FROM` para movimientos.
- Persistencia: no debe existir `localStorage` ni `sessionStorage` para base de datos o registros.
- Resiliencia: una falla ImgBB o Supabase debe dejar operativa la copia OPFS local.
