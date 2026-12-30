// The few fixed lines the bot sends without asking the model: follow-up nudges,
// opt-out, a media acknowledgement, and errors. Deliberately NO "let me check with the team" line.
// in the client's own language. Edit the wording here.
const d = (x) => (x ? new Date(x).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-");
const rs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

const T = {
  en: {
    media: "Got it 👍",
    logo: (url) => url ? `Got your logo, it's on your store now 👍\n${url}` : "Got your logo 👍 It'll be on your store.",
    optedOut: "Okay, no more reminders from us. You can still message anytime.",
    error: "Sorry, something went wrong on our side. Please send that again in a minute.",
    followups: [
      "Hi, just checking in — any thoughts on this?",
      "No rush at all. Whenever you want to take this forward, I'm here.",
    ],
  },
  hinglish: {
    media: "Mil gaya ji 👍",
    logo: (url) => url ? `Logo mil gaya ji, store pe laga diya 👍\n${url}` : "Logo mil gaya ji 👍 Aapke store pe laga denge.",
    optedOut: "Theek hai, ab reminder nahi bhejenge. Aap kabhi bhi message kar sakte hain.",
    error: "Sorry, hamari taraf se kuch gadbad ho gayi. Ek minute baad dobara bhejiye.",
    followups: [
      "Hi, bas puchhna tha — is baare mein kya socha aapne?",
      "Koi jaldi nahi hai ji. Jab bhi aage badhna ho, main yahin hoon.",
    ],
  },
  hi: {
    media: "मिल गया जी 👍",
    logo: (url) => url ? `लोगो मिल गया जी, स्टोर पर लगा दिया 👍\n${url}` : "लोगो मिल गया जी 👍 आपके स्टोर पर लगा देंगे।",
    optedOut: "ठीक है, अब रिमाइंडर नहीं भेजेंगे। आप कभी भी मैसेज कर सकते हैं।",
    error: "क्षमा करें, हमारी तरफ़ से कुछ गड़बड़ हुई। एक मिनट बाद दोबारा भेजिए।",
    followups: [
      "नमस्ते, बस पूछना था — इस बारे में आपने क्या सोचा?",
      "कोई जल्दी नहीं है जी। जब भी आगे बढ़ना हो, मैं यहीं हूँ।",
    ],
  },
};

export const t = (lang) => T[lang] || T.hinglish;

// Owner-side summary for a question the assistant handed over.
export function ownerSummary({ id, name, phone, text, lang, contact, kind }) {
  const lines = [`❓ #${id} · ${name || "Unknown"} (+${phone || "?"})`];
  if (contact?.user) {
    lines.push(`👤 ${contact.user.email || "no email"}`);
    for (const s of contact.sites || []) lines.push(`🏪 ${s.slug || s.domain} · ${s.type} · ${s.status}${s.plan ? " · " + s.plan : ""} · exp ${d(s.expiry_date)}`);
    if (contact.invoices?.length) lines.push(`💳 ${contact.invoices.length} unpaid (${contact.invoices.map((i) => rs(i.amount)).join(", ")})`);
    if (contact.orders?.length) lines.push(`📦 last order ${contact.orders[0].order_no} · ${contact.orders[0].status}`);
  } else {
    lines.push("👤 Not a registered client");
  }
  lines.push(`🗣 ${lang}${kind ? " · " + kind : ""}`, "", `"${text}"`, "",
    `Reply: quote this message with your answer, or  #${id} <answer>  ·  #${id} =<answer no>  ·  #${id} skip`);
  return lines.join("\n");
}

// The owner asking for a demo store in their own words -> { phone, name } (either may be ""),
// or null when it isn't one. `half` is what an earlier message already gave.
const PHONE = /(?<!\d)(?:\+?91[\s-]?)?([6-9]\d{4})[\s-]?(\d{5})(?!\d)/;
const LABEL = /\b(?:(?:store|shop)\s*)?(?:name|naam)\b\s*(?:is\b|hai\b)?\s*[-–:=]*\s*([^\n]+)/i;
const MAKE = /\b(make|create|build|bana\w*|ban[ao])\b/i;
export function parseDemo(raw, half = null) {
  const text = String(raw || "").trim();
  if (/^(#|(plan|won|lost|sold|converted|set|logo|on|off|reset|store(?!\s+(name|naam)\b)|shop(?!\s+(name|naam)\b))\b)/i.test(text)) return null;
  const m = text.match(PHONE);
  const phone = m ? m[1] + m[2] : "";
  const rest = text.replace(PHONE, " ");
  const label = rest.match(LABEL)?.[1].trim() || "";
  // The other half of a request: only a bare number or a labelled name. "Hi" must not become a shop.
  if (half && !/\bdemo\b/i.test(text)) {
    const bare = phone && !/[\p{L}]/u.test(rest);
    return bare || label ? { phone: phone || half.phone, name: label || half.name } : null;
  }
  // "Store name - Visionaries" on its own: the first half, the number comes next.
  if (label && !phone && /^(store|shop)\s+(name|naam)\b/i.test(text)) return { phone: "", name: label };
  if (!/\bdemo\b/i.test(text)) return null;
  const starts = /^demo\b/i.test(text);
  // Without a number it has to be clearly a request, not a sentence that mentions a demo.
  if (!phone && !(MAKE.test(text) && text.split(/\s+/).length <= 8) && !(starts && /^demo\s+\S+$/i.test(text))) return null;
  if (!phone && /\b(today|yesterday|week|month|aaj|kal|analytics|stats)\b/i.test(text)) return null;
  if (label) return { phone, name: label };
  // The exact command keeps the name as typed; otherwise what's left after the asking words is the name.
  const name = starts && phone ? rest.replace(/^demo\s*/i, "")
    : rest.replace(/\b(please|pls|make|create|build|banao|bana ?do|bana ?dena|bana|do|ek|a|an|the|new|free|demo|stores?|shops?|websites?|sites?|for|on|with|number|mobile|named|called|ka|ke|ki|liye|me|hai)\b/gi, " ");
  return { phone, name: name.replace(/\s+/g, " ").replace(/^[\s\-–:,.]+|[\s\-–:,.]+$/g, "") };
}

// Said when a message to the bot isn't a command: short, the full list is one word away.
export const OWNER_HINT = "I didn't get that. Some things you can send:\n• demo 98xxxxxxxx Shop Name\n• stats\n• pending\n\nTo message a client: tell 98xxxxxxxx <what to say>. Send *help* for everything.";

export const OWNER_HELP =
  "Owner commands:\n• Quote a question + type your answer OR an instruction (\"bol do kal ho jayega\") — you get a draft to approve\n• ok — send the draft (saved for next time) · or type a correction to redo it\n• once — send the draft but DON'T save it (one-off: a discount, a deal for this person) · also #12 once\n• #12 <answer> — same, for question 12\n• #12 as is <text> — send your exact words, no drafting\n• #12 =5 — reply with saved answer 5\n• #12 skip — ignore\n• #12 fix <better wording> — rewrite a saved answer\n• demo 98xxxxxxxx Shop Name — build that number a free 7-day demo store now\n• tell 98xxxxxxxx <what to say> — message any client. Leave out what to say and I read the chat and write the next reply · you see it first\n• plan 98xxxxxxxx Starter — put that demo store on a plan and get a payment link (add *paid* at the end if you already have the money) · asks you to confirm first\n• send an image with caption: logo 98xxxxxxxx (or the store's name) — change that store's logo. An image with the demo command works too\n• set 98xxxxxxxx city Surat — change a store's name, city, whatsapp, email, instagram, facebook or layout\n\nOr just say it in your own words, I'll ask before changing anything.\n\n*Reports* (add today, yesterday, week, month or 15 days)\n• stats — everything in one message\n• numbers · clients · stores · payments · orders · analytics\n• pending — everything waiting, with unpaid invoices\n• store shoe-hub (or a number) — one store in detail\n\n*More*\n• won 98xxxxxxxx / lost 98xxxxxxxx — mark how a lead ended (counted in the daily report)\n• ping — is the bot alive and is the backend reachable\n• reset 98xxxxxxxx — forget that chat's history, next message starts fresh\n• on 98xxxxxxxx — let the bot handle that chat (also old chats)\n• off 98xxxxxxxx — bot stays out of that chat\n\nSaved answers + business info: portal → Admin → WhatsApp bot.";
