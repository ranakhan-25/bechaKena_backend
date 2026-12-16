/** Migration runner: node scripts/migrate.cjs [up|down]. Reads .env manually (no extra deps). */
const fs = require("fs"); const path = require("path");
const { Sequelize } = require("sequelize");
const envPath = path.join(__dirname, "..", ".env");
for (const line of (fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const databaseUrl = process.env.DATABASE_URL;
const parsed = databaseUrl ? new URL(databaseUrl) : null;
const useSsl =
  process.env.DB_SSL === "true" ||
  parsed?.searchParams.get("sslmode") === "require";
const sequelize = new Sequelize(
  parsed ? parsed.pathname.replace(/^\//, "") : process.env.DB_NAME || "bechakena",
  parsed ? decodeURIComponent(parsed.username) : process.env.DB_USER || "postgres",
  parsed ? decodeURIComponent(parsed.password) : process.env.DB_PASSWORD || "",
  {
    host: parsed ? parsed.hostname : process.env.DB_HOST || "localhost",
    port: parsed ? Number(parsed.port || 5432) : Number(process.env.DB_PORT || 5432),
    dialect: process.env.DB_DIALECT || "postgres",
    logging: process.env.DB_LOGGING === "true" ? console.log : false,
    ...(useSsl
      ? { dialectOptions: { ssl: { require: true, rejectUnauthorized: false } } }
      : {}),
  },
);
(async () => {
  const dir = path.join(__dirname, "..", "src", "database", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".cjs")).sort();
  await sequelize.query(`CREATE TABLE IF NOT EXISTS "SequelizeMeta" (name VARCHAR PRIMARY KEY)`);
  const [done] = await sequelize.query(`SELECT name FROM "SequelizeMeta"`);
  const doneSet = new Set(done.map((r) => r.name));
  const direction = process.argv[2] === "down" ? "down" : "up";
  if (direction === "up") {
    for (const f of files) {
      if (doneSet.has(f)) { console.log("skip", f); continue; }
      await require(path.join(dir, f)).up(sequelize.getQueryInterface(), Sequelize);
      await sequelize.query(`INSERT INTO "SequelizeMeta" (name) VALUES (?)`, { replacements: [f] });
      console.log("migrated", f);
    }
  } else {
    const last = files.filter((f) => doneSet.has(f)).pop();
    if (!last) { console.log("nothing to undo"); }
    else {
      await require(path.join(dir, last)).down(sequelize.getQueryInterface(), Sequelize);
      await sequelize.query(`DELETE FROM "SequelizeMeta" WHERE name = ?`, { replacements: [last] });
      console.log("undone", last);
    }
  }
  await sequelize.close();
})().catch(async (e) => { console.error(e.message); await sequelize.close().catch(() => {}); process.exit(1); });
