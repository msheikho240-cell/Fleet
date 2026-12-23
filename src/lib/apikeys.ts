import { createHash, randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { effectiveLimits, isLockedOut, subscriptionState } from "@/lib/plans";

/** New secret key. Only its hash is stored, so it can be shown once. */
export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = `fd_live_${randomBytes(24).toString("base64url")}`;
  return { key, prefix: key.slice(0, 12), hash: hashApiKey(key) };
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export interface ApiCaller {
  companyId: string;
  keyId: string;
}

function apiError(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/**
 * Authenticate a third-party request. Accepts "Authorization: Bearer fd_live_…" or "X-API-Key: fd_live_…".
 */
export async function authenticateApiKey(req: NextRequest): Promise<ApiCaller | Response> {
  const header = req.headers.get("authorization") || "";
  const key = (header.toLowerCase().startsWith("bearer ") ? header.slice(7) : req.headers.get("x-api-key") || "").trim();
  if (!key.startsWith("fd_")) return apiError(401, "Missing API key. Send it as: Authorization: Bearer fd_live_…");

  const found = await prisma.apiKey.findUnique({
    where: { keyHash: hashApiKey(key) },
    include: {
      company: {
        select: {
          id: true,
          plan: true,
          status: true,
          trialEndsAt: true,
          currentPeriodEnd: true,
          stripeSubscriptionId: true,
          closedAt: true,
          apiAccess: true,
        },
      },
    },
  });
  if (!found || found.revokedAt) return apiError(401, "Invalid or revoked API key");

  const c = found.company;
  if (isLockedOut(c)) return apiError(403, "This account is paused");
  if (!effectiveLimits(c).api) return apiError(403, "API access is not switched on for this account");
  const state = subscriptionState(c);
  if (!state.active) return apiError(402, state.message || "Subscription not active");

  // Don't write on every call — once a minute is plenty for "last used"
  if (!found.lastUsedAt || Date.now() - found.lastUsedAt.getTime() > 60000) {
    await prisma.apiKey.update({ where: { id: found.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return { companyId: c.id, keyId: found.id };
}
