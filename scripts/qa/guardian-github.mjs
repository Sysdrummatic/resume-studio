// Fixed GitHub API origin, bounded requests, read-only token. No mutation,
// installation/admin or Projects-v2 permission is required.
export function githubReadClient({ repository, token, fetchImpl = fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || "")) {
    throw new Error("Set GITHUB_REPOSITORY to owner/name.");
  }
  return async function get(resource) {
    if (!resource.startsWith("/") || resource.startsWith("//")) throw new Error("Invalid GitHub resource.");
    const url = new URL(`https://api.github.com/repos/${repository}${resource}`);
    const response = await fetchImpl(url, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status} for requested resource`);
    return response.json();
  };
}

export async function boundedPages(get, resource, maxPages = 5) {
  const values = [];
  for (let page = 1; page <= maxPages; page++) {
    const separator = resource.includes("?") ? "&" : "?";
    const rows = await get(`${resource}${separator}per_page=100&page=${page}`);
    if (!Array.isArray(rows)) throw new Error("GitHub pagination returned an invalid response.");
    values.push(...rows);
    if (rows.length < 100) return { values, truncated: false };
  }
  return { values, truncated: true };
}

// Issue/PR titles are not trusted as Markdown or HTML.
export function safeText(value) {
  return String(value ?? "").replace(/[\r\n\t]/g, " ").slice(0, 180).replace(/[&<>|\\`*_[\]]/g, (char) =>
    `&#${char.charCodeAt(0)};`);
}
