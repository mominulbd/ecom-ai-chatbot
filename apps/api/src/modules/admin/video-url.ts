/** YouTube watch/short/youtu.be links (or a bare id) -> privacy-enhanced embed URL. Other providers unchanged. */
export function normalizeVideoUrl(provider: "youtube" | "bunny" | "url", url: string): string {
  if (provider !== "youtube") return url;
  const id = youtubeIdFromUrl(url);
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : url;
}

export function youtubeIdFromUrl(url: string): string | null {
  if (/^[A-Za-z0-9_-]{11}$/.test(url)) return url;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be") return validId(u.pathname.slice(1));
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (u.pathname === "/watch") return validId(u.searchParams.get("v"));
      const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
      return validId(m?.[1] ?? null);
    }
  } catch {
    return null;
  }
  return null;
}

function validId(v: string | null): string | null {
  return v && /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null;
}
