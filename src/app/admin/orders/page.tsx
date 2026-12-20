"use client";

// Orders page redirects to dispatch (dispatch IS the orders view with extra controls)
import { redirect } from "next/navigation";
export default function OrdersPage() {
  redirect("/admin/dispatch");
}
