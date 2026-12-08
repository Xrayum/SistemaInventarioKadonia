function parsePositiveInteger(value, name, defaultValue) {
  const rawValue = value === undefined ? defaultValue : value;
  if (
    (typeof rawValue !== "string" && typeof rawValue !== "number") ||
    !/^[1-9]\d*$/.test(String(rawValue))
  ) {
    throw new Error(`El parámetro ${name} debe ser un entero positivo.`);
  }

  const parsedValue = Number(rawValue);
  if (!Number.isSafeInteger(parsedValue)) {
    throw new Error(`El parámetro ${name} está fuera de rango.`);
  }
  return parsedValue;
}

function parsePagination(query, defaultLimit = 20, maxLimit = 100) {
  const page = parsePositiveInteger(query.page, "page", 1);
  const limit = parsePositiveInteger(query.limite, "limite", defaultLimit);
  if (limit > maxLimit) {
    throw new Error(`El parámetro limite no puede superar ${maxLimit}.`);
  }

  return { page, limit };
}

module.exports = parsePagination;
