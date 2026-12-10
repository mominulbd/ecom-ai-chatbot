import type { Locale, Namespace } from "./config";
import { namespaces } from "./config";

type NamespaceMessages = Record<string, unknown>;
export type Messages = Record<Namespace, NamespaceMessages>;

async function loadNamespace(locale: Locale, ns: Namespace): Promise<NamespaceMessages> {
  // Bundler-friendly dynamic import (one chunk per locale/namespace).
  const mod = (await import(`../messages/${locale}/${ns}.json`)) as { default: NamespaceMessages };
  return mod.default;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Deep merge: values from `override` win; missing keys fall back to `base`. */
function deepMerge(base: NamespaceMessages, override: NamespaceMessages): NamespaceMessages {
  const out: NamespaceMessages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const prev = out[key];
    out[key] = isPlainObject(prev) && isPlainObject(value) ? deepMerge(prev, value) : value;
  }
  return out;
}

/**
 * Loads every namespace for `locale` and merges them into one messages object
 * keyed by namespace: `{ common: {...}, auth: {...}, ... }`.
 * English strings that are missing fall back to Bangla (the source language), and vice versa,
 * so a partially translated namespace never renders raw keys.
 */
export async function loadMessages(locale: Locale): Promise<Messages> {
  const fallback: Locale = locale === "bn" ? "en" : "bn";
  const entries = await Promise.all(
    namespaces.map(async (ns) => {
      const [primary, secondary] = await Promise.all([loadNamespace(locale, ns), loadNamespace(fallback, ns)]);
      return [ns, deepMerge(secondary, primary)] as const;
    }),
  );
  return Object.fromEntries(entries) as Messages;
}
