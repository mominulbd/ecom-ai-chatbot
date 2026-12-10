/** Request header set by proxy.ts with the requested path (layouts don't receive the pathname). */
export const PATHNAME_HEADER = "x-pathname";

/** Cookie names used by the web app. */
export const COOKIES = {
  locale: "NEXT_LOCALE",
  theme: "ecom_theme",
  workspace: "ecom_ws",
  sidebar: "ecom_sidebar",
} as const;
