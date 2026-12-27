import { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify, JWTPayload } from "jose";
import { supabasePool } from "../db.js";
import type { Actor } from "../services/ticketAccess.js";

const JWKS_URL = `${process.env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`;
const JWKS = createRemoteJWKSet(new URL(JWKS_URL));

export interface AuthedRequest extends Request {
  user?: JWTPayload;
}

// The signed-in user as the services expect it. Only use behind requireAuth,
// which guarantees req.user is set from a verified token.
export function getActor(req: AuthedRequest): Actor {
  return {
    sub: req.user?.sub as string,
    appRole: req.user?.appRole as string | undefined,
  };
}

export const requireAuth = async (
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
) => {
  const authHeader = req.headers.authorization;
  // check if it exists and if it starts with "Bearer"
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Missing bearer token in Authorization header",
    });
  }

  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    // not havign this check would mean that token could possible be null and screw up the verification
    return res.status(401).json({
      error: "Invalid Authorization header format. Expected 'Bearer <token>'",
    });
  }

  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, JWKS, {
      issuer: `${process.env.SUPABASE_URL}/auth/v1`,
      audience: "authenticated",
    }));
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  // Kept out of the token check on purpose: a database failure here is a server
  // problem, not a bad token. When both shared one catch, a misnamed connection
  // string env var on Vercel showed up as a 401 for every signed-in user, with
  // nothing in the logs.
  let permLevel: string | undefined;
  try {
    const { rows } = await supabasePool.query(
      `select perm_level from public.users where id = $1`,
      [payload.sub],
    );
    permLevel = rows[0]?.perm_level;
  } catch (err) {
    console.error("requireAuth: failed to load perm_level", err);
    return res.status(500).json({ error: "Server error" });
  }

  req.user = { ...payload, appRole: permLevel };
  next();
};
