// Lets Node run the website's plain JavaScript modules the way Vite does:
// imports without ".js", and import.meta.env (filled with harmless test values).
const ENV = JSON.stringify({
  VITE_SUPABASE_URL: "https://test.supabase.co",
  VITE_SUPABASE_ANON_KEY: "test-anon-key",
  VITE_FORECAST_API_URL: "https://api.test",
  MODE: "test", DEV: false, PROD: false,
});

export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
      for (const ext of [".js", "/index.js"]) {
        try { return await next(specifier + ext, context); } catch { /* try next */ }
      }
    }
    throw err;
  }
}

export async function load(url, context, next) {
  const out = await next(url, context);
  if (url.includes("/src/") && out.source) {
    const src = String(out.source);
    if (src.includes("import.meta.env")) return { ...out, source: src.replaceAll("import.meta.env", `(${ENV})`) };
  }
  return out;
}
