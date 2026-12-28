import type { Config } from "./config.ts";

export interface Identity {
  /** Member number in Scoutnet. */
  id: string;
  email: string;
  isAdmin: boolean;
}

interface Roles {
  roles?: { key?: unknown }[];
}

/** Checks a role written as <type>:<id>:<role> against ScoutID's `memberships` claim, where the types are in plural. */
const hasRole = (memberships: unknown, role: string): boolean => {
  const [type, id, key] = role.split(":");
  if (!type || !id || !key || typeof memberships !== "object" || memberships === null) return false;
  const byType = memberships as Record<string, Record<string, Roles | undefined> | undefined>;
  const roles = (byType[`${type}s`] ?? byType[type])?.[id]?.roles;
  return Array.isArray(roles) && roles.some((r) => r?.key === key);
};

/**
 * Reads who logged in from ScoutID's claims. Uses the member number, since neither `sub` nor the
 * email address is certain to stay the same or be unique in ScoutID.
 */
export const readIdentity = (claims: Record<string, unknown>, admins: Config["admins"]): Identity | null => {
  const id = claims.scoutnet_member_no;
  if (typeof id !== "string" || !/^\d+$/.test(id)) return null;
  return {
    id,
    email: typeof claims.email === "string" ? claims.email : "",
    isAdmin: admins.roles.some((role) => hasRole(claims.memberships, role)),
  };
};
