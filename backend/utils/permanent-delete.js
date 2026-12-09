function parsePermanentDeleteRequest(idValue, reasonValue) {
  const id = Number(idValue);
  const reason = typeof reasonValue === "string" ? reasonValue.trim() : "";
  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    reason.length < 3 ||
    reason.length > 255
  ) {
    const error = new Error(
      "El identificador o el motivo de eliminación no son válidos."
    );
    error.status = 400;
    throw error;
  }
  return { id, reason };
}

function assertNoReferences(references) {
  const relatedRecord = Object.entries(references).find(([, count]) =>
    Number(count) > 0
  );
  if (relatedRecord) {
    const error = new Error(
      `No se puede eliminar definitivamente: existen registros relacionados (${relatedRecord[0]}).`
    );
    error.status = 409;
    throw error;
  }
}

module.exports = {
  assertNoReferences,
  parsePermanentDeleteRequest
};
