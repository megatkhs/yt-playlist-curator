import { OidcAuthError, verifyGoogleOidcHeader } from "./auth/oidc.js";
import { curateFromRelayPayload } from "./curator.js";
import { resolveCuratorSettings, type WorkerEnv } from "./env.js";
import { discordRelayPayloadSchema } from "./protocol.js";
import { YouTubeClient, type YouTubePlaylistApi } from "./youtube/client.js";

export interface WorkerDependencies {
  verifyAuth?: typeof verifyGoogleOidcHeader;
  createYouTubeClient?: (env: WorkerEnv) => YouTubePlaylistApi;
  now?: () => Date;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function defaultCreateYouTubeClient(env: WorkerEnv): YouTubePlaylistApi {
  const clientId = env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = env.YOUTUBE_CLIENT_SECRET?.trim();
  const refreshToken = env.YOUTUBE_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing YouTube OAuth secrets (YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN)"
    );
  }

  return new YouTubeClient({ clientId, clientSecret, refreshToken });
}

export function createWorkerHandler(deps: WorkerDependencies = {}): ExportedHandler<WorkerEnv> {
  const verifyAuth = deps.verifyAuth ?? verifyGoogleOidcHeader;
  const createYouTubeClient = deps.createYouTubeClient ?? defaultCreateYouTubeClient;
  const now = deps.now ?? (() => new Date());

  return {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
      const url = new URL(request.url);

      if (url.pathname === "/health") {
        return jsonResponse({ status: "ok" });
      }

      if (url.pathname !== "/webhook") {
        return jsonResponse({ error: "Not Found" }, 404);
      }

      if (request.method !== "POST") {
        return jsonResponse({ error: "Method Not Allowed" }, 405);
      }

      if (env.SKIP_AUTH !== "true") {
        const expectedAudience = env.OIDC_AUDIENCE?.trim() || url.origin;
        const allowedEmail = env.ALLOWED_SERVICE_ACCOUNT_EMAIL?.trim();
        if (!allowedEmail) {
          console.error("ALLOWED_SERVICE_ACCOUNT_EMAIL is not configured");
          return jsonResponse({ error: "Server authentication misconfigured" }, 500);
        }

        try {
          await verifyAuth(request.headers.get("Authorization"), {
            expectedAudience,
            allowedServiceAccountEmail: allowedEmail,
          });
        } catch (err) {
          const message = err instanceof OidcAuthError ? err.message : "Unauthorized";
          console.warn("OIDC authentication failed:", message);
          return jsonResponse({ error: "Unauthorized" }, 401);
        }
      }

      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        return jsonResponse({ error: "Invalid JSON body" }, 400);
      }

      const parsed = discordRelayPayloadSchema.safeParse(rawBody);
      if (!parsed.success) {
        return jsonResponse(
          {
            error: "Invalid webhook payload",
            issues: parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
          400
        );
      }

      try {
        const youtube = createYouTubeClient(env);
        const settings = resolveCuratorSettings(env);
        const outcome = await curateFromRelayPayload(parsed.data, youtube, settings, now());

        if (outcome.kind === "ignored") {
          return new Response(null, { status: 204 });
        }

        console.log(
          JSON.stringify({
            event: "curated",
            route: parsed.data.route,
            messageId: parsed.data.message.id,
            videoIds: outcome.videoIds,
            allPlaylistId: outcome.allPlaylistId,
            createdAllPlaylist: outcome.createdAllPlaylist,
            monthlyPlaylistId: outcome.monthlyPlaylistId,
            createdMonthlyPlaylist: outcome.createdMonthlyPlaylist,
            addedToAllCount: outcome.addedToAllCount,
            addedToMonthlyCount: outcome.addedToMonthlyCount,
          })
        );

        return jsonResponse(outcome.response, 200);
      } catch (err) {
        console.error("Failed to curate YouTube playlist:", err);
        return jsonResponse(
          { error: err instanceof Error ? err.message : "Internal Server Error" },
          502
        );
      }
    },
  };
}

export default createWorkerHandler();
