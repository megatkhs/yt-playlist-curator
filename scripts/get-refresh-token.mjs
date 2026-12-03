#!/usr/bin/env node
/**
 * One-time local helper to obtain a YouTube OAuth2 refresh token.
 *
 * Prerequisites:
 *   1. Enable "YouTube Data API v3" in Google Cloud Console.
 *   2. Create an OAuth 2.0 Client ID (Desktop app or Web app with redirect URI
 *      http://127.0.0.1:8788/callback).
 *   3. Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in `.dev.vars` (or `.env`)
 *      or pass them as environment variables, then run:
 *        pnpm run oauth:token
 */

import http from "node:http";

function loadEnvFileIfPresent(path) {
  try {
    process.loadEnvFile(path);
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "ENOENT") {
      return;
    }
    throw err;
  }
}

loadEnvFileIfPresent(".dev.vars");
loadEnvFileIfPresent(".env");

const CLIENT_ID = process.env.YOUTUBE_CLIENT_ID;
const CLIENT_SECRET = process.env.YOUTUBE_CLIENT_SECRET;
const PORT = Number(process.env.OAUTH_PORT ?? 8788);
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = "https://www.googleapis.com/auth/youtube";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error(
    "Missing YOUTUBE_CLIENT_ID or YOUTUBE_CLIENT_SECRET. Set them in .dev.vars (or .env), or run: YOUTUBE_CLIENT_ID=... YOUTUBE_CLIENT_SECRET=... pnpm run oauth:token"
  );
  process.exit(1);
}

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.searchParams.set("client_id", CLIENT_ID);
authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("scope", SCOPE);
authUrl.searchParams.set("access_type", "offline");
authUrl.searchParams.set("prompt", "consent");

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (url.pathname !== "/callback") {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error || !code) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Authorization failed: ${error ?? "missing code"}`);
    server.close();
    process.exitCode = 1;
    return;
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });

    const data = await tokenRes.json();
    if (!tokenRes.ok || !data.refresh_token) {
      throw new Error(`Token exchange failed: ${JSON.stringify(data)}`);
    }

    console.log("\n=== YouTube OAuth2 Refresh Token ===");
    console.log(data.refresh_token);
    console.log("====================================\n");
    console.log("Save this in .dev.vars (local) or via:");
    console.log("  pnpm exec cf workers secrets update YOUTUBE_REFRESH_TOKEN --text <token>");

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Success! You can close this tab and return to your terminal.");
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Failed to exchange authorization code. Check your terminal.");
    process.exitCode = 1;
  } finally {
    server.close();
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("Open this URL in your browser to authorize YouTube playlist access:\n");
  console.log(authUrl.toString());
  console.log(`\nWaiting for callback on ${REDIRECT_URI} ...`);
});
