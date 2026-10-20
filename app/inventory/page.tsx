import Workspace from "../views/workspace-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Product Inventory",
  description: "Compare your browser-local product inventory with affected configurations in recent NVD CVE records.",
  robots: { index: false, follow: false },
};

export default function InventoryPage() {
  return <Workspace page="inventory" />;
}
