import { createRemoteJWKSet, jwtVerify } from "jose";

const GOOGLE_JWKS_URL = new URL("https://www.googleapis.com/oauth2/v3/certs");
const GOOGLE_ISSUER = "https://accounts.google.com";

const googleJwks = createRemoteJWKSet(GOOGLE_JWKS_URL);

export interface OidcVerifyOptions {
  expectedAudience: string;
  allowedServiceAccountEmail: string;
  jwks?: ReturnType<typeof createRemoteJWKSet>;
}

export interface VerifiedOidcIdentity {
  email: string;
  subject: string | undefined;
}

export class OidcAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OidcAuthError";
  }
}

export async function verifyGoogleOidcHeader(
  authHeader: string | null,
  options: OidcVerifyOptions
): Promise<VerifiedOidcIdentity> {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new OidcAuthError("Missing Bearer token");
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new OidcAuthError("Empty Bearer token");
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(token, options.jwks ?? googleJwks, {
      issuer: GOOGLE_ISSUER,
      audience: options.expectedAudience,
    });
    payload = verified.payload;
  } catch (err) {
    throw new OidcAuthError(
      `Invalid OIDC token: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const email = typeof payload.email === "string" ? payload.email : null;
  const emailVerified = payload.email_verified === true;

  if (!email || !emailVerified || email !== options.allowedServiceAccountEmail) {
    throw new OidcAuthError("OIDC token service account is not allowed");
  }

  return {
    email,
    subject: typeof payload.sub === "string" ? payload.sub : undefined,
  };
}
