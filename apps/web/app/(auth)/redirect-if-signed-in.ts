import { redirect } from "next/navigation";
import { getMe } from "@/lib/api-server";
import { safeRedirectPath } from "@/lib/utils";

/** On login/signup: a valid session skips the form. Errors (API down) just render the form. */
export async function redirectIfSignedIn(next: string | undefined): Promise<void> {
  let signedIn = false;
  try {
    signedIn = (await getMe()) !== null;
  } catch {
    signedIn = false;
  }
  if (signedIn) redirect(safeRedirectPath(next, "/home"));
}
