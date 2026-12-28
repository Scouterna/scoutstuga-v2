import assert from "node:assert/strict";
import { test } from "node:test";
import { readIdentity } from "../src/identity.ts";

// Shortened from scoutid-keycloak-provider/config_support/id_token_example.json
const claims = {
  sub: "abc12345-abc1-abc1-abc1-abc123456789",
  preferred_username: "9876543@scoutnet",
  scoutnet_member_no: "9876543",
  email: "teo.leader@ms.example.com",
  memberships: {
    groups: { "999": { name: "Scoutkåren", is_primary: true, roles: [{ id: 136, key: "it_manager", name: "IT Manager" }] } },
    troops: {},
    organisations: { "111": { roles: [{ id: 68, key: "board_member" }] } },
  },
};
const isAdmin = (memberships: unknown, ...roles: string[]) => readIdentity({ ...claims, memberships }, { roles, userIds: [] })?.isAdmin;

test("reads the member number and roles from ScoutID's own example", () => {
  assert.deepEqual(readIdentity(claims, { roles: [], userIds: [] }), { id: "9876543", email: "teo.leader@ms.example.com", isAdmin: false });
  assert.equal(isAdmin(claims.memberships, "organisation:111:board_member"), true);
  assert.equal(isAdmin(claims.memberships, "group:999:it_manager"), true);
});

test("a role has to match on type, id and name", () => {
  assert.equal(isAdmin(claims.memberships, "organisation:999:it_manager"), false);
  assert.equal(isAdmin(claims.memberships, "organisation:112:board_member"), false);
  assert.equal(isAdmin(claims.memberships, "organisation:111:board"), false);
});

test("missing, shortened or odd memberships give no rights", () => {
  // ScoutID leaves out everything but groups when someone has too many roles
  for (const memberships of [undefined, null, "x", [], {}, { groups: {}, error: "memberships_truncated" }, { organisations: { "692": {} } }, { organisations: { "692": { roles: "employee_expanded" } } }]) {
    assert.equal(isAdmin(memberships, "organisation:692:employee_expanded", "", "::", "organisation:692"), false);
  }
});
