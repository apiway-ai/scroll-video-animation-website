/**
 * Runs once when the server starts. This landing keeps no data, so a production server without DATABASE_URL (any
 * static-friendly host) starts without one; with a database (Apiway gives one) the schema is brought up to date for
 * whatever you add later.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL && process.env.NODE_ENV === "production") return;
  const { migrate } = await import("./lib/migrate");
  await migrate();
}

/** Every server error goes to Apiway when the site runs there; elsewhere this does nothing. */
export async function onRequestError(error: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { apiway } = await import("./apiway-kit/sdk");
  await apiway.reportError(error, { path: request.path });
}
