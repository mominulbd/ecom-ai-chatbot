"use client";

import { api } from "@/lib/api";

/** Downloads the product CSV template from the API (keeps auth + workspace header). */
export async function downloadCsvTemplate(): Promise<void> {
  const csv = await api.call("productsCsvTemplate");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "products-template.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
