import { redirect } from "next/navigation";

// Orders live in Dispatch (same list with extra controls)
export default function OrdersPage() {
  redirect("/admin/dispatch");
}
