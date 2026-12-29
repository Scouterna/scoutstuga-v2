/** All settings come from the environment, so the same image runs anywhere. */

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
};

const optional = (name: string, fallback: string): string => process.env[name]?.trim() || fallback;

const list = (name: string, fallback: string): string[] =>
  optional(name, fallback)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const yesOrNo = (name: string): boolean => {
  const value = optional(name, "false");
  if (value !== "true" && value !== "false") throw new Error(`Setting ${name} must be true or false`);
  return value === "true";
};

const port = (): number => {
  const value = Number(optional("PORT", "8080"));
  if (!Number.isInteger(value) || value < 0 || value > 65535) throw new Error("Setting PORT must be a port number");
  return value;
};

export const loadConfig = () => {
  const sessionSecret = required("SESSION_SECRET");
  if (sessionSecret.length < 32) throw new Error("Setting SESSION_SECRET must be at least 32 characters");

  return {
    port: port(),
    /** The site's own address. ScoutID sends people back here after login. */
    publicUrl: new URL(required("PUBLIC_URL")),
    /** Encrypts the login cookie. Changing it logs everyone out. */
    sessionSecret,
    scoutId: {
      issuer: optional("SCOUTID_ISSUER", "https://id.scouterna.se/realms/scoutid"),
      clientId: optional("SCOUTID_CLIENT_ID", "scoutstuga"),
      clientSecret: required("SCOUTID_CLIENT_SECRET"),
    },
    /**
     * Who is an administrator is decided here and by the roles in ScoutID, never by the database.
     */
    admins: {
      /** Written as <type>:<id>:<role>, as in the `memberships` claim. */
      roles: list("ADMIN_ROLES", "organisation:692:employee_expanded"),
      /** Member numbers. */
      userIds: list("ADMIN_USER_IDS", ""),
    },
    /** Google Maps keys are visible to visitors by design. Restrict this one to the site's addresses in Google Cloud. */
    mapsApiKey: optional("MAPS_API_KEY", ""),
    /** For test sites, so that nobody finds made-up listings through a search engine. */
    hideFromSearchEngines: yesOrNo("HIDE_FROM_SEARCH_ENGINES"),
  };
};

export const loadDataConfig = () => ({
  cosmos: {
    endpoint: required("COSMOS_ENDPOINT"),
    key: required("COSMOS_KEY"),
    database: optional("COSMOS_DATABASE", "scoutstuga"),
  },
  storage: {
    account: required("STORAGE_ACCOUNT"),
    key: required("STORAGE_KEY"),
    container: optional("STORAGE_CONTAINER", "photos"),
    endpoint: process.env.STORAGE_ENDPOINT?.trim() || undefined,
  },
});

export type Config = ReturnType<typeof loadConfig>;
export type DataConfig = ReturnType<typeof loadDataConfig>;
