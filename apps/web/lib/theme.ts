/**
 * Theme constants shared by the server root layout and the client ThemeProvider.
 * Lives outside any "use client" module so Server Components get real values (not client references).
 */
export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_COOKIE = "ecom_theme";

/**
 * Inline script for <head>: resolves "system" before first paint (no flash).
 * The server already sets data-theme for explicit light/dark cookies.
 */
export const themeInitScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark|system)/);var p=m?m[1]:"system";var r=p==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;var d=document.documentElement;d.setAttribute("data-theme",r);d.style.colorScheme=r;}catch(e){}})();`;
