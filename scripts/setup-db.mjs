import mysql from "mysql2/promise";
import fs from "node:fs";
import path from "node:path";

/**
 * Apply scripts/migrate.sql to the configured MySQL database.
 *
 * npm run db:setup
 *
 * The migration is idempotent and additive: it only adds missing columns,
 * indexes and tables. Existing rows, columns and constraints are preserved,
 * so running this against a live database is safe and repeatable.
 *
 * Note: the migration uses DELIMITER, which is a mysql *client* directive,
 * not server SQL. It is therefore parsed and executed statement by statement
 * here rather than sent as one multi-statement string.
 */

const DB = {
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "root",
  database: process.env.DB_NAME ?? "employee_monitoring",
  multipleStatements: false,
};

/**
 * Split a .sql file into executable statements.
 * Honours DELIMITER changes and skips -- comments and blank statements.
 */
function splitStatements(source) {
  const statements = [];
  let delimiter = ";";
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      current += ch;
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === "-" && next === "-") {
        inLineComment = true;
        current += ch;
        continue;
      }
      if (ch === "#") {
        inLineComment = true;
        current += ch;
        continue;
      }
      // DELIMITER directive: "<optional whitespace>DELIMITER <token>"
      const rest = source.slice(i);
      const delimMatch = /^DELIMITER[ \t]+(\S+)[ \t]*\r?\n/i.exec(rest);
      if (delimMatch && /(^|\n)[ \t]*$/i.test(linePrefix(source, i))) {
        delimiter = delimMatch[1];
        i += delimMatch[0].length - 1;
        continue;
      }
    }

    if (ch === "'" && !inDouble) {
      // Handle escaped quote and doubled quote inside string literals.
      if (inSingle && (next === "'" || source[i - 1] === "\\")) {
        current += ch + next;
        i += 1;
        continue;
      }
      inSingle = !inSingle;
      current += ch;
      continue;
    }

    if (ch === '"' && !inSingle) {
      if (inDouble && (next === '"' || source[i - 1] === "\\")) {
        current += ch + next;
        i += 1;
        continue;
      }
      inDouble = !inDouble;
      current += ch;
      continue;
    }

    if (!inSingle && !inDouble && source.startsWith(delimiter, i)) {
      const trimmed = stripLeadingComments(current.trim());
      if (trimmed) statements.push(trimmed);
      current = "";
      i += delimiter.length - 1;
      continue;
    }

    current += ch;
  }

  const tail = stripLeadingComments(current.trim());
  if (tail) statements.push(tail);
  return statements;
}

/** Remove leading `--` / `#` comment lines so each statement logs readably. */
function stripLeadingComments(text) {
  const lines = text.split("\n");
  let start = 0;
  while (start < lines.length) {
    const t = lines[start].trim();
    if (t === "" || t.startsWith("--") || t.startsWith("#")) start += 1;
    else break;
  }
  return lines.slice(start).join("\n").trim();
}

/** Text between the previous newline and index i, used to detect directive position. */
function linePrefix(source, i) {
  const start = source.lastIndexOf("\n", i - 1) + 1;
  return source.slice(start, i);
}

function isOnlyComments(text) {
  return text
    .split("\n")
    .every((line) => {
      const t = line.trim();
      return t === "" || t.startsWith("--") || t.startsWith("#");
    });
}

async function main() {
  const sqlPath = path.join(process.cwd(), "scripts", "migrate.sql");
  if (!fs.existsSync(sqlPath)) {
    console.error(`Migration file not found: ${sqlPath}`);
    process.exit(1);
  }

  const source = fs.readFileSync(sqlPath, "utf8");
  const statements = splitStatements(source);

  // migrate.sql begins with `USE employee_monitoring;`. That directive is
  // hardcoded, so leaving it in place makes this script silently ignore
  // DB_NAME and always migrate the production database instead. The
  // connection already selects DB_NAME, so the directive is dropped here and
  // the statement is reported rather than executed.
  const kept = [];
  let skippedUse = null;
  for (const statement of statements) {
    const useMatch = /^USE\s+`?([A-Za-z0-9_$]+)`?\s*$/i.exec(statement);
    if (useMatch) {
      skippedUse = useMatch[1];
      continue;
    }
    kept.push(statement);
  }
  statements.length = 0;
  statements.push(...kept);

  const conn = await mysql.createConnection(DB);
  console.log(`Connected to ${DB.user}@${DB.host}:${DB.port}`);
  console.log(`Target database: ${DB.database}`);
  if (skippedUse && skippedUse !== DB.database) {
    console.log(
      `Note: migrate.sql contains "USE ${skippedUse}", which is ignored in favour of DB_NAME=${DB.database}.`,
    );
  }
  console.log(`Applying ${statements.length} statements from scripts/migrate.sql\n`);

  let applied = 0;
  try {
    for (const statement of statements) {
      const label = statement.replace(/\s+/g, " ").slice(0, 78);
      try {
        await conn.query(statement);
        applied += 1;
        console.log(`  ok   ${label}`);
      } catch (error) {
        // CREATE INDEX has no IF NOT EXISTS on older servers; the guard
        // procedure already covers that, so a duplicate here is unexpected.
        console.error(`  FAIL ${label}`);
        throw error;
      }
    }
  } finally {
    await conn.end();
  }

  console.log(`\nMigration complete: ${applied}/${statements.length} statements applied.`);
  console.log("Schema is additive-only; existing data was not modified.");
}

main().catch((error) => {
  console.error("\nDatabase setup failed:", error.message);
  if (error.code) console.error(`  MySQL code: ${error.code}`);
  process.exit(1);
});