import { redirect } from "next/navigation";
import type * as React from "react";
import { getMe, resolveWorkspaceId } from "@/lib/api-server";
import { OnboardingFrame } from "@/components/onboarding/onboarding-frame";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/login?next=%2Fonboarding");
  const workspaceId = await resolveWorkspaceId(me);
  return (
    <OnboardingFrame me={me} workspaceId={workspaceId}>
      {children}
    </OnboardingFrame>
  );
}
