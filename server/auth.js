import { createRemoteJWKSet, jwtVerify } from "jose";
import { HttpError } from "./errors.js";

let remoteJwks;
let configuredJwksUrl;

function getAuthConfiguration() {
  const projectUrl = process.env.SUPABASE_URL;
  const jwksUrl = process.env.SUPABASE_JWKS_URL;
  const allowedUserIds = (process.env.SUPABASE_ALLOWED_USER_IDS || "")
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);

  if (!projectUrl || !jwksUrl || allowedUserIds.length === 0) {
    throw new HttpError(
      503,
      "Supabase authentication and the authorized-user list are not configured on the server.",
    );
  }

  let projectOrigin;
  let jwks;
  try {
    projectOrigin = new URL(projectUrl);
    jwks = new URL(jwksUrl);
  } catch {
    throw new HttpError(503, "Supabase authentication URLs are invalid.");
  }

  const expectedJwks = new URL("/auth/v1/.well-known/jwks.json", projectOrigin);
  if (
    projectOrigin.protocol !== "https:" ||
    jwks.protocol !== "https:" ||
    jwks.href !== expectedJwks.href
  ) {
    throw new HttpError(503, "Supabase authentication URLs do not match.");
  }

  return {
    issuer: `${projectOrigin.origin}/auth/v1`,
    jwksUrl: jwks.href,
    allowedUserIds,
  };
}

export async function requireSupabaseUser(request, response, next) {
  const match = request.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new HttpError(401, "Sign in to use the workshop API.");
  }

  const configuration = getAuthConfiguration();
  if (!remoteJwks || configuredJwksUrl !== configuration.jwksUrl) {
    remoteJwks = createRemoteJWKSet(new URL(configuration.jwksUrl), {
      timeoutDuration: 5000,
      cooldownDuration: 30000,
    });
    configuredJwksUrl = configuration.jwksUrl;
  }

  let payload;
  try {
    const verified = await jwtVerify(match[1], remoteJwks, {
      issuer: configuration.issuer,
      audience: "authenticated",
    });
    payload = verified.payload;
  } catch (error) {
    if (error.code === "ERR_JWKS_TIMEOUT" || error.code === "ERR_JWKS_FETCH_FAILED") {
      throw new HttpError(503, "Supabase token verification is temporarily unavailable.");
    }
    throw new HttpError(401, "The sign-in token is invalid or expired.");
  }

  if (typeof payload.sub !== "string" || payload.role !== "authenticated") {
    throw new HttpError(401, "The sign-in token is not valid for this application.");
  }
  if (!configuration.allowedUserIds.includes(payload.sub.toLowerCase())) {
    throw new HttpError(403, "This Supabase user is not authorized for the workshop.");
  }

  request.authUser = { id: payload.sub };
  request.authToken = match[1];
  next();
}
