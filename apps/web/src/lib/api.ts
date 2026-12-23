// Server-side data access. Client components use `useApi` from ./client.
const BASE = process.env.ATLAS_API_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Never cached here: a corrected or retracted record must change on the next request. The API keeps its own caches and clears them. */
export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const get = () => fetch(`${BASE}/api/v1${path}`, { ...init, cache: "no-store" });
  const repeatable = !init?.method || init.method === "GET";
  let res: Response;
  try {
    res = await get().catch((e) => { if (repeatable) return get(); throw e; });   // one retry: an idle connection may have closed
  } catch {
    throw new ApiError(503, "The Atlas data service is not reachable. Start it with `pnpm dev:api`.");
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? "Not found" : `The data service returned ${res.status}`);
  return res.json() as Promise<T>;
}

export async function apiOrNull<T = any>(path: string): Promise<T | null> {
  try { return await api<T>(path); } catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
}

export const SITE = { name: "Emergency Services Intelligence Atlas", org: "Applied Insight", tagline: "How emergency services work together before, during and after community disruptions",
  url: process.env.ATLAS_PUBLIC_URL ?? "http://localhost:3000" };
