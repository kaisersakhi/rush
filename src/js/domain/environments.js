export const ENVIRONMENTS = [
  { id: "prod", label: "Production", short: "Prod", color: "#E5484D" },
  { id: "staging", label: "Staging", short: "Staging", color: "#E2A336" },
  { id: "preview", label: "Preview", short: "Preview", color: "#8E4EC6" },
  { id: "dev", label: "Development", short: "Dev", color: "#0090FF" },
  { id: "qa", label: "QA", short: "QA", color: "#30A46C" },
  { id: "local", label: "Local", short: "Local", color: "#8B8D98" },
];

const BY_ID = new Map(ENVIRONMENTS.map((env) => [env.id, env]));

export const environmentById = (id) => BY_ID.get(id) ?? null;

const LOCAL_HOST = /^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0$)|\.(local|localhost|test|internal)$/;

/** A hostname label like "staging" in "app.staging.acme.io" or "api-dev.acme.io". */
const hasLabel = (hostname, words) => new RegExp(`(^|[.\\-_])(${words})([.\\-_\\d]|$)`).test(hostname);

/** Guesses the deployment environment from the address alone. Production is never guessed. */
export function guessEnvironment(url) {
  let hostname;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (LOCAL_HOST.test(hostname)) return "local";
  if (hasLabel(hostname, "staging|stage|stg")) return "staging";
  if (hasLabel(hostname, "preview|pr-\\d+") || hostname.includes("-git-")) return "preview";
  if (hasLabel(hostname, "dev|develop|development|sandbox")) return "dev";
  if (hasLabel(hostname, "qa|uat|test|testing")) return "qa";
  return null;
}
