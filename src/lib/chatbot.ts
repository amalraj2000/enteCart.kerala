/**
 * The shop assistant ("chatbot"). No AI service and no cost: it recognises what the customer wants from keywords in English, Manglish and
 * Malayalam, then answers from the shop's own data (settings, categories, products, the customer's orders) or sends them to the right page.
 * `answer()` is pure apart from the lookups passed in `ctx`, so it is unit-tested without a database.
 */
import { hasMalayalam, lev, searchItems, type SearchDoc } from "./search";
import { CANCEL_POLICY } from "./orderPolicy";

export type Reply = {
  text: string;
  links?: { label: string; href: string }[];
  products?: { id: number; public_id: string | null; title: string; price: number; image: string; out: boolean }[];
  quick?: string[];
};

export type ChatProduct = SearchDoc & { public_id: string | null; price: number; image_url: string; images?: string; stock: number };
export type ChatCtx = {
  settings: { phone: string; whatsapp: string; email: string; hours: string };
  categories: { id: number; name: string }[];
  products: ChatProduct[];                 // every visible product (for search)
  newest: ChatProduct[];
  best: ChatProduct[];
  welcomeVoucher: number | null;           // ₹ off the first order, null when off or already used
  orders: (() => Promise<{ id: number; public_id: string | null; order_no: string | null; status: string; total: number; paid: boolean; online: boolean }[]>) | null; // null = not logged in
};

export type Intent =
  | "greet" | "thanks" | "bye" | "howto" | "track" | "orders" | "cancel" | "returns" | "cart" | "wishlist" | "whatsapp" | "contact" | "delivery"
  | "ack" | "identity" | "smalltalk" | "issue" | "areas" | "invoice" | "quality" | "payment" | "voucher" | "categories" | "new" | "best" | "account" | "login" | "about" | "help" | "search";

const FILLER = /\b(please|pls|plz|show me|show|find me|find|search for|search|do you have|have you got|i want|i need|i am looking for|looking for|want to buy|want|need|buy|get me|give me|can i get|can you|is there|are there|any|some|the|a|an|of|for|me|my|what|which|who|whom|whose|how|why|when|where|is|are|am|was|were|do|does|did|can|could|will|would|should|your|you|i|it|this|that|there|here|tell|about|something|anything|with|in|on|to|at|available|availability|in stock|have|has|got|ente|enikku|enik|venam|vendam|undo|undo|kittumo|kittuo|tharu|kaanikku|kanikku)\b|ഉണ്ടോ|വേണം|വേണ്ടത്|കാണിക്കൂ|കാണിക്കു|എനിക്ക്|തരുമോ|കിട്ടുമോ/giu;

// Highest priority first. Latin words use \b so "order" does not match inside another word; Malayalam has no word boundaries, so it is matched as plain text.
const RULES: [Intent, RegExp][] = [
  ["identity", /\b(your name|who are you|what are you|are you (a |an )?(bot|human|robot|real|ai|person|chatbot)|who (made|built|created) you|what('s| is) this (bot|chat))\b|നിന്റെ പേര്|നിങ്ങളുടെ പേര്|നീ ആരാണ്/iu],
  ["smalltalk", /\b(how are you|how r u|how('s| is) it going|what'?s up|wassup|are you (ok|fine|there|online)|good (job|bot))\b|സുഖമാണോ|എന്തുണ്ട് വിശേഷം/iu],
  ["howto", /\bhow (do i|to|can i|should i)\b.*\b(order|buy|purchase|place|shop)\b|\b(order|buy) cheyyam\b|എങ്ങനെ.*(ഓർഡർ|വാങ്ങ)/iu],
  ["track", /\b(track|tracking|where is my|where's my|order status|status of|when will|when do i get|delivered yet|enthayi|evide ethi)\b|എവിടെ.*(ഓർഡർ|പാഴ്സൽ)|ഓർഡർ.*(സ്റ്റാറ്റസ്|എവിടെ|എപ്പോൾ)/iu],
  ["issue", /\b(damag(ed|e)|broken|defect(ive)?|wrong (item|product|size|colou?r)|missing|not (received|delivered|arrived|working|got)|haven'?t (received|got)|complain(t)?|bad (quality|product)|(problem|issue) with)\b|കേടായ|കിട്ടിയില്ല|പ്രശ്നം|പരാതി/iu],
  ["cancel", /\bcancel(l?ation|led|ing)?\b|റദ്ദ്|ക്യാൻസൽ|കാൻസൽ/iu],
  ["returns", /\b(return|returns|refund|exchange|replace|replacement)\b|റിട്ടേൺ|റീഫണ്ട്|തിരിച്ച്/iu],
  ["orders", /\b(my orders?|orders?|order history|purchases?|ordr)\b|ഓർഡർ/iu],
  ["cart", /\b(cart|basket|checkout|check out)\b|കാർട്ട്/iu],
  ["wishlist", /\b(wish ?list|favou?rites?|saved items?)\b|വിഷ്‌ലിസ്റ്റ്|വിഷ്ലിസ്റ്റ്|ഇഷ്ടപ്പെട്ട/iu],
  ["whatsapp", /\bwhats ?app\b|വാട്സ്?ആപ്പ്?|വാട്‌സ്ആപ്പ്/iu],
  ["account", /\b(account|profile|password|my details|change (name|password|address)|avatar)\b|അക്കൗണ്ട്|പ്രൊഫൈൽ|പാസ്‌വേഡ്|പാസ്വേഡ്/iu],
  ["contact", /\b(contact|phone|call|number|email|mail|address|location|timings?|hours|open|support|customer care|talk to|human|agent)\b|ബന്ധപ്പെ|ഫോൺ|നമ്പർ|വിലാസം|സമയം/iu],
  ["areas", /\b(which|what) (areas?|places?|districts?|states?|pincodes?)\b|\b(pin ?code|do you deliver|deliver(y)? (to|in|at|outside)|outside kerala|all india|other states?|international|abroad|tamil ?nadu|karnataka|bangalore|chennai)\b|ഏതൊക്കെ സ്ഥലത്ത്|കേരളത്തിന് പുറത്ത്/iu],
  ["invoice", /\b(invoice|bill|gst|receipt|tax invoice)\b|ബിൽ|ഇൻവോയ്സ്/iu],
  ["quality", /\b(original|genuine|authentic|warranty|guarantee|branded|quality)\b|ഒറിജിനൽ|വാറന്റി|ഗുണമേന്മ/iu],
  ["delivery", /\b(deliver(y|ed)?|shipping|ship|courier|how long|how many days|delivery charges?|free delivery|dispatch)\b|ഡെലിവറി|എത്ര ദിവസം|ഷിപ്പിംഗ്|കൊറിയർ/iu],
  ["payment", /\b(pay|payment|payments|cod|cash on delivery|upi|gpay|google pay|phonepe|card|netbanking|razorpay)\b|പേയ്മെന്റ്|പേയ്‌മെന്റ്|പണം|ക്യാഷ്/iu],
  ["voucher", /\b(voucher|coupon|promo|offers?|first order|welcome)\b|ഓഫർ|കൂപ്പൺ|വൗച്ചർ/iu],
  ["categories", /\b(categor(y|ies)|browse|what (do|all) you sell|what do you have|what all|products? list|collections?)\b|വിഭാഗ|എന്തൊക്കെ/iu],
  ["new", /\b(new arrivals?|new products?|newest|latest|just in|new stuff)\b|പുതിയ/iu],
  ["best", /\b(best sell(er|ers|ing)|bestsellers?|popular|trending|top sell(ing|ers)|most (loved|sold|ordered))\b|ബെസ്റ്റ്|ഏറ്റവും കൂടുതൽ/iu],
  ["login", /\b(log ?in|log ?out|sign ?in|sign ?up|register|create account)\b|ലോഗിൻ|രജിസ്റ്റർ/iu],
  ["about", /\b(about (you|us|the shop|enteCart)|who are you|who is this|what is this)\b|നിങ്ങളെ കുറിച്ച്|ആരാണ്/iu],
  ["thanks", /\b(thanks?|thank you|thx|nanni|tnx|ty)\b|നന്ദി/iu],
  ["bye", /\b(bye|goodbye|see you|tata|ok bye)\b|വിട|ബൈ\b/iu],
  ["help", /\b(help|what can you do|options|menu|commands)\b|സഹായം|ഹെൽപ്പ്/iu],
  ["greet", /^\s*(hi+|hello+|hey+|hai|hii+|namaste|namaskaram|good (morning|afternoon|evening)|ഹായ്|ഹലോ|നമസ്കാരം|നമസ്തേ)/iu],
];

const GREET_WORDS = ["hello", "hallo", "hellow", "hey", "heyy", "hola", "namaste", "namaskaram", "namaskar", "hi", "hii", "hiii", "hai", "hy", "hlo", "hlw", "yo"];
/** "hi", "helo", "hellooo", "hey there": a greeting even when mistyped. Only for short messages. */
export function isGreeting(text: string): boolean {
  const w = text.toLowerCase().replace(/[^\p{L}\p{M} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!w.length || w.length > 3) return false;
  const f = w[0].replace(/(.)\1{2,}/g, "$1$1");
  if (GREET_WORDS.includes(f)) return w.length === 1 || !/order|deliver|pay|cancel|refund|track/.test(w.join(" "));
  return f.length >= 4 && GREET_WORDS.filter((g) => g.length >= 4).some((g) => lev(f, g, 1) <= 1) && (w.length === 1 || !/order|deliver|pay|cancel|refund|track/.test(w.join(" ")));
}

// Words people mistype often. Each word of 5+ letters that is one slip away from one of these is read as that word (for understanding the request only; product searches use the original spelling).
const VOCAB = ["delivery", "shipping", "payment", "cancel", "cancellation", "refund", "return", "returns", "exchange", "tracking", "order", "orders", "wishlist", "checkout", "categories", "category", "contact", "whatsapp", "voucher", "coupon", "offers", "account", "profile", "password", "register", "thanks", "address", "pincode", "invoice", "damaged", "received", "arrivals", "seller", "sellers", "popular", "trending", "available", "original", "customer", "problem", "complaint", "warranty"];
const SHORT_FIX: Record<string, string> = { oder: "order", ordr: "order", ordrs: "orders", odrer: "order", ordar: "order", trak: "track", cancl: "cancel", pymnt: "payment", delvery: "delivery", delivry: "delivery", wishlst: "wishlist", cartt: "cart", crt: "cart", contct: "contact", refnd: "refund", retun: "return" };
export function fixTypos(text: string): string {
  return text.replace(/[\p{L}]+/gu, (w) => {
    const l = w.toLowerCase();
    if (SHORT_FIX[l]) return SHORT_FIX[l];
    if (l.length < 5 || hasMalayalam(l) || VOCAB.includes(l)) return w;
    const max = l.length >= 8 ? 2 : 1;
    const hit = VOCAB.find((v) => v[0] === l[0] && Math.abs(v.length - l.length) <= max && lev(l, v, max) <= max);
    return hit || w;
  });
}

export function detectIntent(raw: string): Intent {
  if (isGreeting(raw)) return "greet";
  if (/^\s*(o+k+(ay)?|k|fine|cool|great|nice|good|alright|got it|yes|yeah|yep|yup|no|nope|hmm+|sure|ശരി|ഓക്കേ|ഓകെ|ആം|ഇല്ല)[\s!.]*$/iu.test(raw)) return "ack";
  const t = fixTypos(raw.trim());
  // A plain greeting ("hi", "hello there") is a greeting; "hi, where is my order" is about the order.
  const greetOnly = /^\s*(hi+|hello+|hey+|hai|hii+|namaste|namaskaram|ഹായ്|ഹലോ|നമസ്കാരം|നമസ്തേ)[\s!.,]*(there|bro|chetta|chechi)?[\s!.]*$/iu.test(t);
  if (greetOnly) return "greet";
  for (const [intent, re] of RULES) if (intent !== "greet" && re.test(t)) return intent;
  if (RULES.find(([i]) => i === "greet")![1].test(t) && words(t) <= 3) return "greet";
  return "search";
}
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** "under 500", "below ₹500", "500 രൂപയ്ക്ക് താഴെ", "above 1000", "between 200 and 400". */
export function parsePrice(text: string): { min?: number; max?: number; rest: string } {
  let rest = text;
  let min: number | undefined, max: number | undefined;
  const num = "(?:₹|rs\\.?|inr)?\\s*(\\d{1,6})(?:\\s*(?:₹|rs\\.?|rupees?|രൂപ(?:യ്ക്ക്|ക്ക്)?))?";
  const take = (re: RegExp, f: (m: RegExpMatchArray) => void) => { const m = rest.match(re); if (m) { f(m); rest = rest.replace(m[0], " "); } };
  take(new RegExp(`between\\s*${num}\\s*(?:and|to|-)\\s*${num}`, "i"), (m) => { min = Math.min(+m[1], +m[2]); max = Math.max(+m[1], +m[2]); });
  take(new RegExp(`(?:under|below|less than|upto|up to|within|max(?:imum)?|cheaper than|budget(?: of)?)\\s*${num}`, "i"), (m) => { max = +m[1]; });
  take(new RegExp(`${num}\\s*(?:ku|ന്|nu)?\\s*(?:thaazhe|thazhe|താഴെ|kuravu|കുറവ്|aakathe|ഉള്ളിൽ)`, "iu"), (m) => { max = +m[1]; });
  take(new RegExp(`(?:above|over|more than|minimum|min|atleast|at least|from)\\s*${num}`, "i"), (m) => { min = +m[1]; });
  take(new RegExp(`${num}\\s*(?:ku|ന്|nu)?\\s*(?:mukalil|മുകളിൽ|ennathil kooduthal)`, "iu"), (m) => { min = +m[1]; });
  return { min, max, rest };
}

const cleanQuery = (t: string) => t.replace(FILLER, " ").replace(/[?!.,]+/g, " ").replace(/\s+/g, " ").trim();
const inr = (n: number) => "₹" + Number(n).toLocaleString("en-IN");
const MENU = ["My orders", "Browse categories", "New arrivals", "Delivery info", "Contact us"];
const cardOf = (p: ChatProduct) => ({ id: p.id, public_id: p.public_id, title: p.title, price: p.price, image: firstImage(p), out: p.stock <= 0 });
function firstImage(p: { images?: string; image_url: string }): string {
  try { const a = JSON.parse(p.images || "[]"); if (Array.isArray(a) && typeof a[0] === "string") return a[0]; } catch { /* use image_url */ }
  return p.image_url || "";
}

/** Facts that also appear on the Shipping & cancellation page — keep in step with it. */
const DELIVERY_EN = "We deliver across Kerala. Orders are usually confirmed within one working day and reach you in 3–7 working days. Delivery is currently free.";
const DELIVERY_ML = "കേരളത്തിലുടനീളം ഞങ്ങൾ ഡെലിവറി ചെയ്യും. ഓർഡർ സാധാരണ ഒരു പ്രവൃത്തി ദിവസത്തിനുള്ളിൽ കൺഫേം ചെയ്യും, 3–7 പ്രവൃത്തി ദിവസത്തിനുള്ളിൽ എത്തും. ഡെലിവറി ഇപ്പോൾ സൗജന്യമാണ്.";

export async function answer(raw: string, ctx: ChatCtx): Promise<Reply> {
  const text = raw.trim().slice(0, 200);
  const ml = hasMalayalam(text);
  const s = ctx.settings;
  const intent = detectIntent(text);
  const t = (en: string, mal: string) => (ml ? mal : en);
  const contactLinks = [
    ...(s.whatsapp ? [{ label: "Chat on WhatsApp", href: `https://wa.me/${s.whatsapp.replace(/\D/g, "")}` }] : []),
    ...(s.phone ? [{ label: `Call ${s.phone}`, href: `tel:${s.phone}` }] : []),
    { label: "Contact page", href: "/contact" },
  ];

  switch (intent) {
    case "greet":
      return { text: t("Hi! I'm the enteCart assistant. I can find products, show your orders and answer questions about delivery, payment and cancellation. What do you need?", "നമസ്കാരം! ഞാൻ enteCart അസിസ്റ്റന്റ് ആണ്. ഉൽപ്പന്നങ്ങൾ കണ്ടെത്താനും ഓർഡറുകൾ കാണിക്കാനും ഡെലിവറി, പേയ്മെന്റ് ചോദ്യങ്ങൾക്ക് ഉത്തരം നൽകാനും ഞാൻ സഹായിക്കാം. എന്താണ് വേണ്ടത്?"), quick: MENU };
    case "ack":
      return { text: t("Okay! Let me know if you need anything else.", "ശരി! മറ്റെന്തെങ്കിലും വേണമെങ്കിൽ പറയൂ."), quick: MENU };
    case "identity":
      return { text: t("I'm the enteCart shopping assistant, a helper built into this shop. I can find products, show your orders and answer questions about delivery, payment and cancellation.", "ഞാൻ enteCart ഷോപ്പിംഗ് അസിസ്റ്റന്റ് ആണ്. ഉൽപ്പന്നങ്ങൾ കണ്ടെത്താനും ഓർഡറുകൾ കാണിക്കാനും ഡെലിവറി, പേയ്മെന്റ്, ക്യാൻസലേഷൻ ചോദ്യങ്ങൾക്ക് ഉത്തരം നൽകാനും ഞാൻ സഹായിക്കും."), quick: MENU };
    case "smalltalk":
      return { text: t("I'm doing great, thanks for asking! How can I help you shop today?", "എനിക്ക് സുഖമാണ്, നന്ദി! ഇന്ന് എന്താണ് വേണ്ടത്?"), quick: MENU };
    case "issue":
      return { text: t("I'm sorry about that. Please contact us with your order number and we'll sort it out. You can also open the order from My Orders.", "ബുദ്ധിമുട്ടുണ്ടായതിൽ ക്ഷമിക്കണം. ഓർഡർ നമ്പറുമായി ഞങ്ങളെ ബന്ധപ്പെടൂ, ഞങ്ങൾ പരിഹരിക്കാം."), links: [...contactLinks, { label: "My orders", href: "/orders" }] };
    case "areas":
      return { text: t("We deliver across Kerala. Enter your full address and pincode at checkout. If your area can't be served, we'll contact you.", "കേരളത്തിലുടനീളം ഞങ്ങൾ ഡെലിവറി ചെയ്യും. ചെക്ക്ഔട്ടിൽ പൂർണ്ണ വിലാസവും പിൻകോഡും നൽകുക."), links: [{ label: "Shipping & cancellation", href: "/shipping-cancellation" }] };
    case "invoice":
      return { text: t("For a bill or invoice, please contact us with your order number.", "ബിൽ അല്ലെങ്കിൽ ഇൻവോയ്സിനായി ഓർഡർ നമ്പറുമായി ഞങ്ങളെ ബന്ധപ്പെടുക."), links: contactLinks };
    case "quality":
      return { text: t("Each product page shows its photos, description and who sells it. For questions about quality or warranty of a particular product, please contact us.", "ഓരോ ഉൽപ്പന്ന പേജിലും ഫോട്ടോകൾ, വിവരണം, വിൽപ്പനക്കാരൻ എന്നിവ കാണാം. ഗുണമേന്മ/വാറന്റി സംബന്ധിച്ച ചോദ്യങ്ങൾക്ക് ഞങ്ങളെ ബന്ധപ്പെടുക."), links: contactLinks };
    case "thanks":
      return { text: t("You're welcome! Anything else I can help with?", "സ്വാഗതം! മറ്റെന്തെങ്കിലും സഹായം വേണോ?"), quick: MENU };
    case "bye":
      return { text: t("Bye! Happy shopping with enteCart.", "ശരി, വീണ്ടും കാണാം! സന്തോഷകരമായ ഷോപ്പിംഗ്."), };
    case "help":
      return { text: t("I can: find products (try “cotton saree under 500”), show your orders, open your cart or wishlist, and answer questions about delivery, payment, cancellation and contact details.", "ഉൽപ്പന്നങ്ങൾ തിരയാനും (ഉദാ: “saree 500 താഴെ”), ഓർഡറുകൾ കാണിക്കാനും, കാർട്ട്/വിഷ്‌ലിസ്റ്റ് തുറക്കാനും, ഡെലിവറി, പേയ്മെന്റ്, ക്യാൻസലേഷൻ സംബന്ധിച്ച ചോദ്യങ്ങൾക്ക് ഉത്തരം നൽകാനും എനിക്ക് കഴിയും."), quick: MENU };
    case "howto":
      return { text: t("It's easy: 1) find a product and tap Add to Cart (or Buy Now), 2) open your cart and press Checkout, 3) enter your address, 4) choose Cash on Delivery or pay online. You'll need to log in at checkout.", "ലളിതമാണ്: 1) ഉൽപ്പന്നം തിരഞ്ഞെടുത്ത് Add to Cart അല്ലെങ്കിൽ Buy Now അമർത്തുക, 2) കാർട്ട് തുറന്ന് Checkout അമർത്തുക, 3) വിലാസം നൽകുക, 4) ക്യാഷ് ഓൺ ഡെലിവറി അല്ലെങ്കിൽ ഓൺലൈൻ പേയ്മെന്റ് തിരഞ്ഞെടുക്കുക."), links: [{ label: "Open cart", href: "/cart" }, { label: "Browse products", href: "/" }] };
    case "track":
    case "orders": {
      if (!ctx.orders) return { text: t("Please log in to see your orders.", "ഓർഡറുകൾ കാണാൻ ദയവായി ലോഗിൻ ചെയ്യുക."), links: [{ label: "Go to My Orders", href: "/orders" }], quick: ["Login"] };
      const list = await ctx.orders();
      if (!list.length) return { text: t("You haven't placed any orders yet.", "നിങ്ങൾ ഇതുവരെ ഓർഡർ ചെയ്തിട്ടില്ല."), links: [{ label: "Start shopping", href: "/" }] };
      const lines = list.slice(0, 3).map((o) => `${o.order_no || `#${o.id}`}: ${o.status}${o.online && !o.paid && o.status !== "Cancelled" ? " (payment pending)" : ""}, ${inr(o.total)}`);
      return {
        text: `${t("Your latest orders", "നിങ്ങളുടെ ഏറ്റവും പുതിയ ഓർഡറുകൾ")}:\n${lines.join("\n")}`,
        links: [...list.slice(0, 3).map((o) => ({ label: `Open ${o.order_no || `#${o.id}`}`, href: `/orders/${o.public_id || o.id}` })), { label: "All orders", href: "/orders" }],
      };
    }
    case "cancel":
      return { text: `${CANCEL_POLICY.slice(0, 2).join(" ")} ${t("Returns are not available.", "റിട്ടേൺ ലഭ്യമല്ല.")}`, links: [{ label: "My orders", href: "/orders" }, { label: "Shipping & cancellation", href: "/shipping-cancellation" }] };
    case "returns":
      return { text: t("Returns are not available, so please check your parcel when it arrives, before you pay. You can cancel an order from My Orders while its status is “Placed”.", "റിട്ടേൺ ലഭ്യമല്ല, അതിനാൽ പാഴ്സൽ കിട്ടുമ്പോൾ പണം നൽകുന്നതിന് മുമ്പ് പരിശോധിക്കുക. ഓർഡർ “Placed” ആയിരിക്കുമ്പോൾ My Orders-ൽ നിന്ന് റദ്ദാക്കാം."), links: [{ label: "Shipping & cancellation", href: "/shipping-cancellation" }] };
    case "cart":
      return { text: t("Here is your cart.", "ഇതാ നിങ്ങളുടെ കാർട്ട്."), links: [{ label: "Open cart", href: "/cart" }] };
    case "wishlist":
      return { text: t("Here is your wishlist.", "ഇതാ നിങ്ങളുടെ വിഷ്‌ലിസ്റ്റ്."), links: [{ label: "Open wishlist", href: "/wishlist" }] };
    case "account":
      return { text: t("You can change your name, photo, saved address and password in Profile settings.", "പ്രൊഫൈൽ സെറ്റിംഗ്സിൽ പേര്, ഫോട്ടോ, വിലാസം, പാസ്‌വേഡ് എന്നിവ മാറ്റാം."), links: [{ label: "Profile settings", href: "/account" }] };
    case "login":
      return { text: t("Use the Login / Register button at the top of the page. You can sign in with email or phone.", "പേജിന്റെ മുകളിലുള്ള Login / Register ബട്ടൺ ഉപയോഗിക്കുക. ഇമെയിൽ അല്ലെങ്കിൽ ഫോൺ ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യാം."), links: [{ label: "Profile settings", href: "/account" }] };
    case "about":
      return { text: t("enteCart.kerala is Kerala's friendly online store: handpicked products delivered to your doorstep.", "enteCart.kerala കേരളത്തിന്റെ സ്വന്തം ഓൺലൈൻ സ്റ്റോർ ആണ്: തിരഞ്ഞെടുത്ത ഉൽപ്പന്നങ്ങൾ വീട്ടുപടിക്കൽ എത്തിക്കുന്നു."), links: [{ label: "About us", href: "/about" }, { label: "FAQ", href: "/faq" }] };
    case "delivery":
      return { text: t(DELIVERY_EN, DELIVERY_ML), links: [{ label: "Shipping & cancellation", href: "/shipping-cancellation" }] };
    case "payment":
      return { text: t("You can pay online (UPI, cards, netbanking via Razorpay) or choose Cash on Delivery and pay when the parcel arrives.", "ഓൺലൈനായി (UPI, കാർഡ്, നെറ്റ്ബാങ്കിംഗ്) പണം നൽകാം, അല്ലെങ്കിൽ ക്യാഷ് ഓൺ ഡെലിവറി തിരഞ്ഞെടുത്ത് പാഴ്സൽ കിട്ടുമ്പോൾ നൽകാം."), links: [{ label: "Shipping & cancellation", href: "/shipping-cancellation" }] };
    case "voucher":
      return ctx.welcomeVoucher
        ? { text: t(`New customers get ${inr(ctx.welcomeVoucher)} off their first order. Tap Apply at checkout.`, `പുതിയ ഉപഭോക്താക്കൾക്ക് ആദ്യ ഓർഡറിൽ ${inr(ctx.welcomeVoucher)} കിഴിവ്. Checkout-ൽ Apply അമർത്തുക.`), links: [{ label: "Open cart", href: "/cart" }] }
        : { text: t("There is no offer running for your account right now. Check New arrivals and Best sellers for the latest products.", "ഇപ്പോൾ നിങ്ങൾക്ക് ലഭ്യമായ ഓഫറുകൾ ഇല്ല. പുതിയ ഉൽപ്പന്നങ്ങൾ കാണൂ."), quick: ["New arrivals", "Best sellers"] };
    case "contact":
    case "whatsapp": {
      const bits = [s.phone && `Phone: ${s.phone}`, s.email && `Email: ${s.email}`, s.hours && `Hours: ${s.hours}`].filter(Boolean);
      return { text: bits.length ? `${t("You can reach us here", "ഞങ്ങളെ ഇവിടെ ബന്ധപ്പെടാം")}:\n${bits.join("\n")}` : t("You can reach us from the contact page.", "ബന്ധപ്പെടാൻ Contact പേജ് സന്ദർശിക്കുക."), links: contactLinks };
    }
    case "categories":
      return ctx.categories.length
        ? { text: t("Pick a category:", "ഒരു വിഭാഗം തിരഞ്ഞെടുക്കൂ:"), links: ctx.categories.slice(0, 10).map((c) => ({ label: c.name, href: `/?category=${c.id}` })) }
        : { text: t("Here are all our products.", "ഇതാ എല്ലാ ഉൽപ്പന്നങ്ങളും."), links: [{ label: "All products", href: "/" }] };
    case "new":
      return ctx.newest.length ? { text: t("Our newest products:", "ഏറ്റവും പുതിയ ഉൽപ്പന്നങ്ങൾ:"), products: ctx.newest.slice(0, 4).map(cardOf), links: [{ label: "See all", href: "/" }] } : { text: t("No products yet.", "ഉൽപ്പന്നങ്ങൾ ഇല്ല."), links: [{ label: "Home", href: "/" }] };
    case "best":
      return ctx.best.length ? { text: t("Most loved by our customers:", "ഉപഭോക്താക്കൾ ഏറ്റവും ഇഷ്ടപ്പെടുന്നത്:"), products: ctx.best.slice(0, 4).map(cardOf), links: [{ label: "See all", href: "/" }] } : { text: t("Best sellers will show here once orders come in. Meanwhile, see our newest products.", "ഓർഡറുകൾ വരുമ്പോൾ ബെസ്റ്റ് സെല്ലേഴ്സ് ഇവിടെ കാണാം."), quick: ["New arrivals"] };
    default:
      break;
  }

  // Product search: "cotton saree under 500", "ചെരുപ്പ്", "kurti"
  const { min, max, rest } = parsePrice(text);
  const q = cleanQuery(rest);
  const asked = /^\s*(what|which|who|how|why|when|where|is|are|do|does|did|can|could|will|would|should|tell|explain|ഏത്|എന്ത്|എന്താണ്|എങ്ങനെ|എപ്പോൾ|എവിടെ|എന്തുകൊണ്ട്)\b/iu.test(text) || /[?]\s*$/.test(text) || /^\s*(ഏത്|എന്ത്|എന്താണ്|എങ്ങനെ|എപ്പോൾ|എവിടെ|എന്തുകൊണ്ട്)/u.test(text);
  if (!q || q.length < 2) {
    if (min !== undefined || max !== undefined) {
      const hits = ctx.products.filter((p) => (min === undefined || p.price >= min) && (max === undefined || p.price <= max)).sort((a, b) => a.price - b.price).slice(0, 4);
      return hits.length
        ? { text: t(`Products ${max !== undefined ? `under ${inr(max)}` : `above ${inr(min!)}`}:`, "ഈ വിലയിൽ ഉള്ള ഉൽപ്പന്നങ്ങൾ:"), products: hits.map(cardOf) }
        : { text: t("I couldn't find products in that price range.", "ആ വിലയിൽ ഉൽപ്പന്നങ്ങൾ കണ്ടെത്താനായില്ല."), quick: MENU };
    }
    return { text: t("Sorry, I didn't get that. You can ask me about products, your orders, delivery, payment or cancellation.", "ക്ഷമിക്കണം, മനസ്സിലായില്ല. ഉൽപ്പന്നങ്ങൾ, ഓർഡറുകൾ, ഡെലിവറി, പേയ്മെന്റ് എന്നിവയെക്കുറിച്ച് ചോദിക്കാം."), quick: MENU, links: contactLinks.slice(0, 1) };
  }
  const r = searchItems(q, ctx.products);
  // A question ("what is your return time?") only gets product cards when a product name clearly matches; otherwise it is a question we can't answer.
  const strong = r.hits.length > 0 && r.hits[0]._score >= 24;
  const hits = (asked && !strong ? [] : r.hits).filter((p) => (min === undefined || p.price >= min) && (max === undefined || p.price <= max)).slice(0, 4);
  if (asked && !strong && !hits.length)
    return { text: t("I'm not sure about that one. I can help you find products, check your orders, and answer questions about delivery, payment and cancellation. For anything else, please reach us directly.", "അതിനെക്കുറിച്ച് എനിക്ക് ഉറപ്പില്ല. ഉൽപ്പന്നങ്ങൾ കണ്ടെത്താനും ഓർഡറുകൾ പരിശോധിക്കാനും ഡെലിവറി, പേയ്മെന്റ്, ക്യാൻസലേഷൻ ചോദ്യങ്ങൾക്കും ഞാൻ സഹായിക്കാം. മറ്റുള്ളവയ്ക്ക് ഞങ്ങളെ നേരിട്ട് ബന്ധപ്പെടുക."), quick: MENU, links: contactLinks.slice(0, 2) };
  if (hits.length) {
    const note = r.mode === "corrected" && r.suggestion ? t(`Showing results for “${r.suggestion}”:`, `“${r.suggestion}” എന്നതിനുള്ള ഫലങ്ങൾ:`) : t("Here's what I found:", "ഇതാ കണ്ടെത്തിയത്:");
    return { text: note, products: hits.map(cardOf), links: [{ label: `See all results for “${q}”`, href: `/?q=${encodeURIComponent(q)}` }] };
  }
  if (r.hits.length && (min !== undefined || max !== undefined))
    return { text: t(`I found “${q}” but nothing in that price range.`, `“${q}” ഉണ്ട്, പക്ഷേ ആ വിലയിൽ ഇല്ല.`), links: [{ label: "See all results", href: `/?q=${encodeURIComponent(q)}` }] };
  return {
    text: t(`I couldn't find “${q}”. Try another word, or ask me about delivery, payment or your orders.`, `“${q}” കണ്ടെത്താനായില്ല. മറ്റൊരു വാക്ക് പരീക്ഷിക്കൂ, അല്ലെങ്കിൽ ഡെലിവറി, പേയ്മെന്റ്, ഓർഡർ എന്നിവയെക്കുറിച്ച് ചോദിക്കൂ.`),
    quick: ["Browse categories", "New arrivals", "Contact us"], links: contactLinks.slice(0, 1),
  };
}
