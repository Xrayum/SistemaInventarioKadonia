const test = require("node:test");
const assert = require("node:assert/strict");
const validateProductionConfig = require("../utils/production-config");

const secureProductionConfig = {
  NODE_ENV: "production",
  DB_HOST: "127.0.0.1",
  DB_NAME: "jeans_kadonia",
  DB_USER: "kadonia_app",
  DB_PASSWORD: "private-db-password",
  JWT_SECRET: "a".repeat(64)
};

test("does not enforce production credentials in development", () => {
  assert.doesNotThrow(() => validateProductionConfig({ NODE_ENV: "development" }));
});

test("accepts a production config with a dedicated database user and strong key", () => {
  assert.doesNotThrow(() => validateProductionConfig(secureProductionConfig));
});

test("rejects root, empty database password, and weak production JWT secrets", () => {
  assert.throws(
    () => validateProductionConfig({
      ...secureProductionConfig,
      DB_USER: "root",
      DB_PASSWORD: "",
      JWT_SECRET: "replace-with-a-long-random-secret"
    }),
    /DB_USER.*DB_PASSWORD.*JWT_SECRET/
  );
});
