import { getCustomerPublicFromSession } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getCustomerPublicFromSession();
  if (!customer) {
    return publicJson({ ok: false, customer: null }, { status: 401 });
  }
  return publicJson({
    ok: true,
    customer,
  });
}
