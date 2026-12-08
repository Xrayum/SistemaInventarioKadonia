const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { spawn } = require("node:child_process");
const { pipeline } = require("node:stream/promises");
const dotenv = require("dotenv");

const backendDirectory = path.resolve(__dirname, "..");
const databaseConfigPath = path.join(backendDirectory, ".env");
const backupConfigPath = path.join(backendDirectory, ".backup.env");

function readConfig(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`No se encontró el archivo de configuración ${path.basename(filePath)}.`);
  }
  return dotenv.parse(fs.readFileSync(filePath));
}

function findMysqldump() {
  const configuredPath = process.env.MYSQLDUMP_PATH;
  const candidates = [
    configuredPath,
    path.join(
      process.env.ProgramFiles || "C:\\Program Files",
      "MySQL",
      "MySQL Server 8.0",
      "bin",
      "mysqldump.exe"
    )
  ].filter(Boolean);

  const executable = candidates.find(candidate => fs.existsSync(candidate));
  if (!executable) {
    throw new Error("No se encontró mysqldump.exe. Configura MYSQLDUMP_PATH.");
  }
  return executable;
}

function escapeOptionValue(value) {
  return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function timestamp(date) {
  const parts = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
    "_",
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0"),
    String(date.getSeconds()).padStart(2, "0"),
    "_",
    String(date.getMilliseconds()).padStart(3, "0")
  ];
  return `${parts[0]}${parts[1]}${parts[2]}${parts[3]}${parts[4]}${parts[5]}${parts[6]}${parts[7]}${parts[8]}`;
}

function runDump(executable, defaultsFile, databaseName, partialPath) {
  const child = spawn(
    executable,
    [
      `--defaults-extra-file=${defaultsFile}`,
      "--single-transaction",
      "--skip-lock-tables",
      "--no-tablespaces",
      "--set-gtid-purged=OFF",
      "--databases",
      databaseName
    ],
    { windowsHide: true }
  );
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => {
    stderr = `${stderr}${chunk}`.slice(-4096);
  });

  const output = fs.createWriteStream(partialPath, { flags: "wx", mode: 0o600 });
  const gzip = zlib.createGzip({ level: zlib.constants.Z_BEST_COMPRESSION });
  const dumpPipeline = pipeline(child.stdout, gzip, output);
  const processExit = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", code => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `mysqldump terminó con código ${code}${stderr.trim() ? `: ${stderr.trim()}` : ""}.`
          )
        );
      }
    });
  });

  return Promise.all([dumpPipeline, processExit]).catch(error => {
    if (child.exitCode === null) child.kill();
    throw error;
  });
}

function removeFileIfPresent(filePath) {
  try {
    fs.unlinkSync(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

async function main() {
  const databaseConfig = readConfig(databaseConfigPath);
  const backupConfig = readConfig(backupConfigPath);
  const databaseName = databaseConfig.DB_NAME || "jeans_kadonia";
  const databaseHost = databaseConfig.DB_HOST || "127.0.0.1";
  const backupUser = backupConfig.BACKUP_DB_USER;
  const backupPassword = backupConfig.BACKUP_DB_PASSWORD;
  const backupDirectory = backupConfig.BACKUP_DIRECTORY;
  const retentionDays = Number(backupConfig.BACKUP_RETENTION_DAYS || 30);

  if (!/^[A-Za-z0-9_$-]+$/.test(databaseName)) {
    throw new Error("DB_NAME tiene un formato no compatible con el respaldo.");
  }
  if (!backupUser || !backupPassword || !backupDirectory) {
    throw new Error("Falta configurar las credenciales o la ruta de respaldo.");
  }
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    throw new Error("BACKUP_RETENTION_DAYS debe ser un entero positivo.");
  }

  fs.mkdirSync(backupDirectory, { recursive: true });
  const dumpExecutable = findMysqldump();
  const timestampValue = timestamp(new Date());
  const fileName = `${databaseName}_${timestampValue}.sql.gz`;
  const finalPath = path.join(backupDirectory, fileName);
  const partialPath = path.join(
    backupDirectory,
    `.${fileName}.${crypto.randomBytes(6).toString("hex")}.partial`
  );
  const defaultsPath = path.join(
    os.tmpdir(),
    `kadonia-backup-${crypto.randomBytes(12).toString("hex")}.cnf`
  );

  const defaultsFile = [
    "[client]",
    `host=${escapeOptionValue(databaseHost)}`,
    `user=${escapeOptionValue(backupUser)}`,
    `password=${escapeOptionValue(backupPassword)}`,
    ""
  ].join("\n");
  fs.writeFileSync(defaultsPath, defaultsFile, { flag: "wx", mode: 0o600 });

  try {
    await runDump(dumpExecutable, defaultsPath, databaseName, partialPath);
    const backupSize = fs.statSync(partialPath).size;
    if (backupSize === 0) throw new Error("mysqldump produjo un archivo vacío.");
    fs.renameSync(partialPath, finalPath);
  } finally {
    removeFileIfPresent(defaultsPath);
    removeFileIfPresent(partialPath);
  }

  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const backupPattern = new RegExp(
    `^${databaseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}_\\d{8}_\\d{6}_\\d{3}\\.sql\\.gz$`
  );
  let removed = 0;
  for (const entry of fs.readdirSync(backupDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !backupPattern.test(entry.name)) continue;
    const entryPath = path.join(backupDirectory, entry.name);
    if (fs.statSync(entryPath).mtimeMs < cutoff) {
      fs.unlinkSync(entryPath);
      removed += 1;
    }
  }

  console.log(
    JSON.stringify({
      backupCreated: fileName,
      sizeBytes: fs.statSync(finalPath).size,
      retentionDays,
      expiredBackupsRemoved: removed
    })
  );
}

main().catch(error => {
  console.error(`Error al generar respaldo: ${error.message}`);
  process.exitCode = 1;
});
