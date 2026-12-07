import { getCustomerSession } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return publicJson({ ok: false, customer: null }, { status: 401 });
  }
  return publicJson({
    ok: true,
    customer: {
      id: session.id,
      email: session.email,
      name: session.name,
    },
  });
}
