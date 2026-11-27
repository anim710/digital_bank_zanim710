// Loaded via `--import` before any test file. Points every test at the isolated test database.
Object.assign(process.env, { NODE_ENV: "test" });
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://bank:bank_local_only@localhost:5433/bank_test";
process.env.AUTH_SECRET ??= "test-only-secret-not-used-anywhere-else-0123456789";
