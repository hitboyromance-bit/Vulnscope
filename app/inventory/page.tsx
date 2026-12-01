import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Product Inventory",
  description: "Compare your browser-local product inventory with affected configurations in recent NVD CVE records.",
  robots: { index: false, follow: false },
};

export default function InventoryPage() {
  redirect("/?panel=inventory");
}
