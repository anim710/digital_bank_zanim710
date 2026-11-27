import type { Metadata } from "next";
import { RegisterCustomerPage } from "@/features/customers/RegisterCustomerPage";

export const metadata: Metadata = { title: "Register customer" };

export default function Page() {
  return <RegisterCustomerPage />;
}
