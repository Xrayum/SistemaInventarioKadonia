function validateProductionConfig(env) {
  if (env.NODE_ENV !== "production") return;

  const problems = [];
  if (!env.DB_HOST) problems.push("DB_HOST");
  if (!env.DB_NAME) problems.push("DB_NAME");
  if (!env.DB_USER || env.DB_USER.toLowerCase() === "root") {
    problems.push("DB_USER debe ser una cuenta exclusiva de la aplicación");
  }
  if (!env.DB_PASSWORD) problems.push("DB_PASSWORD");
  if (
    typeof env.JWT_SECRET !== "string" ||
    env.JWT_SECRET.length < 64 ||
    env.JWT_SECRET === "replace-with-a-long-random-secret"
  ) {
    problems.push("JWT_SECRET debe tener al menos 64 caracteres aleatorios");
  }

  if (problems.length > 0) {
    throw new Error(
      `Configuración de producción incompleta: ${problems.join(", ")}.`
    );
  }
}

module.exports = validateProductionConfig;
