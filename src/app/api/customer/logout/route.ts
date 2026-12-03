import { logoutCustomer } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST() {
  await logoutCustomer();
  return publicJson({ ok: true });
}
