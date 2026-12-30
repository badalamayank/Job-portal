/** For scripts that need one or two settings rather than the whole app configuration. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. Run "npm run setup" first.`);
  return value;
}
