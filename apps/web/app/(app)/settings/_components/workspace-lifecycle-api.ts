"use client";

/** Workspace lifecycle calls (endpoints.deleteWorkspace / endpoints.leaveWorkspace) through the typed client. */
import { api } from "@/lib/api";

export async function deleteCurrentWorkspace(confirmName: string): Promise<void> {
  await api.call("deleteWorkspace", { body: { confirmName } });
}

export async function leaveCurrentWorkspace(): Promise<void> {
  await api.call("leaveWorkspace");
}
