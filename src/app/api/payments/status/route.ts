import { NextResponse } from "next/server";
import { maveliEnabled, onlinePaymentsEnabled, santaEnabled } from "@/lib/settings";
import { razorpayConfigured } from "@/lib/razorpay";
export const dynamic = "force-dynamic";

/** Public: should checkout offer "Pay Online"? (switched on by the owner AND Razorpay keys present). Also: which little festive character (Santa / Maveli) is switched on for the checkout? */
export async function GET() {
  const [online, santa, maveli] = await Promise.all([onlinePaymentsEnabled(), santaEnabled(), maveliEnabled()]);
  return NextResponse.json({ online: razorpayConfigured() && online, santa, maveli }, { headers: { "Cache-Control": "no-store" } });
}
