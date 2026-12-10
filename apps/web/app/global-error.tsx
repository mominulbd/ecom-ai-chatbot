"use client";

/** Last-resort boundary (root layout failed): no providers, no i18n — bilingual static copy. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="bn">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, background: "#f8fafc", color: "#0f172a" }}>
        <div style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 22, marginBottom: 8 }}>কিছু একটা ভুল হয়েছে · Something went wrong</h1>
          <p style={{ color: "#475569", marginBottom: 20 }}>পেজটি আবার লোড করুন। · Please reload the page.</p>
          {error.digest ? <p style={{ fontFamily: "monospace", fontSize: 12, color: "#64748b" }}>{error.digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            style={{ background: "#4f46e5", color: "#fff", border: 0, borderRadius: 8, padding: "10px 18px", fontSize: 14, cursor: "pointer" }}
          >
            আবার চেষ্টা করুন · Try again
          </button>
        </div>
      </body>
    </html>
  );
}
