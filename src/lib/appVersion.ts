type VersionEnv = { VITE_APP_VERSION?: string; VITE_BUILD_TIME?: string };

/** "0.6.0 · 29 Nov 2026", or "dev" for local builds without CI metadata. */
export function formatAppVersion(env: VersionEnv, locale: string): string {
  const version = env.VITE_APP_VERSION?.trim() || "dev";
  const built = env.VITE_BUILD_TIME ? new Date(env.VITE_BUILD_TIME) : null;
  if (!built || Number.isNaN(built.getTime())) return version;
  const date = built.toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return `${version} · ${date}`;
}

export function appVersionLabel(locale: string): string {
  return formatAppVersion(import.meta.env, locale);
}
