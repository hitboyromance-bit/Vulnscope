import Link from "next/link";
import { indexHref } from "@/lib/models/research";

export default function NotFound() {
  return (
    <main className="not-found-page">
      <span className="eyebrow">404 · RECORD NOT FOUND</span>
      <h1>This page isn’t in the index.</h1>
      <p>The address may have changed, or the page may no longer be available. Return to the briefing or search the CVE index.</p>
      <div>
        <Link className="not-found-primary" href="/">Return to the briefing</Link>
        <Link href={indexHref()}>Search CVEs</Link>
      </div>
    </main>
  );
}
