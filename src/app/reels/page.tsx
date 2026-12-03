import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getReelsData } from "@/lib/catalog";
import ReelsFeed from "@/components/ReelsFeed";

export const metadata: Metadata = { title: "Reels — enteCart.kerala", description: "Watch product videos and order straight from them.", robots: { index: false, follow: true }, alternates: { canonical: "/reels" } };

export default async function ReelsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [{ enabled, reels }, { p }] = await Promise.all([getReelsData(), searchParams]);
  if (!enabled) notFound(); // the owner switched Reels off (Admin → Settings)
  return <ReelsFeed reels={reels} startId={typeof p === "string" ? p : undefined} />;
}
