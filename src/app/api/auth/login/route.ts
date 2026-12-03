import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { pwTag, setSession } from "@/lib/session";
import { bad, clientIp, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rateLimit";
import { firstError, str, validateAuth } from "@/lib/validate";
import { welcomeName } from "@/lib/staffLabel";

// Compared against when the account doesn't exist, so response time doesn't reveal which accounts exist.
const DUMMY_HASH = "$2b$10$Yd4Q4fYuQgBJO7BpJ3/qi.g8H5D2SoOyMUNjXU/jHPOHF17RQj2ua";

export async function POST(req: Request) {
  const b = await readJson(req);
  if (!b) return bad("Invalid request");
  const err = firstError(validateAuth(b, "login"));
  if (err) return bad(err);
  const id = str(b.identifier).toLowerCase();
  const ip = clientIp(req);
  // The three limit checks (the account one caps guesses per ACCOUNT, however many IPs the attacker uses) and the account lookup are independent,
  // so they run together: one round trip to the database instead of four in a row.
  const c = await db();
  const [okIp, okPair, okAcct, r] = await Promise.all([
    rateLimit(`login-ip:${ip}`, 30, 600), rateLimit(`login:${ip}:${id}`, 8, 600), rateLimit(`login-acct:${id}`, 15, 900),
    c.execute({ sql: "SELECT id, email, phone, password, status, role, name, vendor_name FROM users WHERE email = ? OR phone = ?", args: [id, id] }),
  ]);
  if (!okIp || !okPair || !okAcct) return bad("Too many login attempts. Please wait 10 minutes and try again.", 429);
  const u = r.rows[0];
  const ok = await bcrypt.compare(b.password as string, u ? String(u.password) : DUMMY_HASH);
  if (!u || !ok) return bad("Invalid phone/email or password", 401);

  // One login form for everyone: the user's ROLE decides where they go.
  if (u.role === "admin") { // the owner can never be locked out by a status change
    await setSession("admin", { uid: Number(u.id), ph: pwTag(String(u.password)) });
    return NextResponse.json({ admin: true, welcome: welcomeName({ role: "admin", name: String(u.name || "") }) });
  }
  if (u.status === "blocked") return bad("Your account has been blocked. Please contact support.", 403);
  if (u.status === "inactive") return bad("Your account is inactive. Please contact support.", 403);
  if (u.role === "subadmin") { // sub admin: same login box, admin area
    await setSession("admin", { uid: Number(u.id), ph: pwTag(String(u.password)) });
    return NextResponse.json({ admin: true, welcome: welcomeName({ role: "subadmin", name: String(u.name || ""), vendor_name: String(u.vendor_name || ""), email: u.email ? String(u.email) : null }) });
  }
  await setSession("user", { uid: Number(u.id), identifier: String(u.email || u.phone), ph: pwTag(String(u.password)) });
  return NextResponse.json({ user: { id: Number(u.id), identifier: String(u.email || u.phone) } });
}
