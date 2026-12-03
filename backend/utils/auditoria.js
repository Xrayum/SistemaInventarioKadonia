async function registrarAuditoria(connection, {
  idUsuario,
  accion,
  entidad,
  entidadId = null,
  motivo,
  detalles = null
}) {
  await connection.execute(
    `INSERT INTO auditoria
      (id_usuario, accion, entidad, entidad_id, motivo, detalles)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      idUsuario,
      accion,
      entidad,
      entidadId,
      motivo,
      detalles === null ? null : JSON.stringify(detalles)
    ]
  );
}

module.exports = registrarAuditoria;
