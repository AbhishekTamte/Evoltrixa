/** The GitHub account named in the profile, lower-cased, or "" if there is none. */
export function githubOwner(url: string | null | undefined): string {
  return /github\.com\/([A-Za-z0-9-]+)/i.exec(url ?? "")?.[1]?.toLowerCase() ?? "";
}
export const isOwnRepository = (repository: string, owner: string) => owner !== "" && repository.toLowerCase().startsWith(`${owner}/`);
