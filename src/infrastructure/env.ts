/** The app refuses to run without its settings rather than falling back to a default secret. */
export function requireEnv(name: string, minLength = 1): string {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    throw new Error(`Set ${name} (at least ${minLength} characters). See .env.example.`);
  }
  return value;
}
