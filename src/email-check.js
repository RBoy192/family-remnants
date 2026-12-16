// Checks that a sign-up email is on a real email service, not a made-up one
// like asdf@asdf.com. Used only by /api/signup; existing accounts and log-ins
// are never affected.
//
// RULE picks how strict sign-up is:
//   "providers": only well-known email services (Gmail, Outlook, iCloud, ...).
//                Custom domains (someone@theirfamily.com) are turned away.
//   "mx":        any domain that really receives email (it has MX records in
//                DNS), minus throwaway inbox services.
// Both turn away reserved/placeholder domains and throwaway inboxes.
export const RULE = "mx";

// Well-known email services, including their country variants.
const PROVIDERS = new Set([
  "gmail.com", "googlemail.com",
  "outlook.com", "hotmail.com", "live.com", "msn.com", "passport.com",
  "hotmail.co.uk", "hotmail.fr", "hotmail.de", "hotmail.it", "hotmail.es", "hotmail.ca", "hotmail.com.au",
  "live.co.uk", "live.ca", "live.com.au", "live.fr", "live.nl", "outlook.co.uk", "outlook.fr", "outlook.de", "outlook.sa",
  "yahoo.com", "ymail.com", "rocketmail.com", "yahoo.co.uk", "yahoo.ca", "yahoo.com.au", "yahoo.fr", "yahoo.de",
  "yahoo.it", "yahoo.es", "yahoo.co.in", "yahoo.co.jp", "yahoo.com.br", "yahoo.com.mx",
  "icloud.com", "me.com", "mac.com",
  "proton.me", "protonmail.com", "protonmail.ch", "pm.me",
  "aol.com", "aim.com", "verizon.net",
  "gmx.com", "gmx.net", "gmx.de", "gmx.at", "gmx.ch", "gmx.co.uk", "web.de", "t-online.de",
  "zoho.com", "zohomail.com", "yandex.com", "yandex.ru", "ya.ru", "mail.ru", "inbox.ru", "list.ru", "bk.ru",
  "mail.com", "email.com", "usa.com", "fastmail.com", "fastmail.fm", "hey.com", "tutanota.com", "tuta.io", "tutamail.com",
  "comcast.net", "att.net", "sbcglobal.net", "bellsouth.net", "charter.net", "cox.net", "earthlink.net", "optonline.net",
  "btinternet.com", "sky.com", "virginmedia.com", "talktalk.net", "orange.fr", "free.fr", "laposte.net", "sfr.fr", "wanadoo.fr",
  "libero.it", "virgilio.it", "shaw.ca", "rogers.com", "sympatico.ca", "bigpond.com", "optusnet.com.au",
  "qq.com", "163.com", "126.com", "naver.com", "daum.net", "rediffmail.com", "seznam.cz", "wp.pl", "o2.pl", "interia.pl",
]);

// Domains that exist but nobody really reads mail at, plus placeholders people type to test.
const PLACEHOLDER = new Set([
  "example.com", "example.net", "example.org", "test.com", "test.net", "asdf.com", "asdfg.com", "asdfasdf.com",
  "qwerty.com", "qwer.com", "abc.com", "abcd.com", "aaa.com", "xyz.com", "foo.com", "bar.com", "foobar.com",
  "email.test", "domain.com", "mydomain.com", "yourdomain.com", "company.com", "none.com", "noemail.com", "nomail.com",
  "fake.com", "fakeemail.com", "sample.com", "invalid.com", "123.com",
]);
const RESERVED_TLD = /\.(test|example|invalid|localhost|local|internal|lan|home|corp)$/;

// Throwaway inbox services (anyone can read them; used to skip real sign-up).
const DISPOSABLE = new Set([
  "mailinator.com", "mailinator.net", "mailinator2.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org",
  "guerrillamail.biz", "guerrillamail.de", "guerrillamailblock.com", "sharklasers.com", "grr.la", "pokemail.net", "spam4.me",
  "10minutemail.com", "10minutemail.net", "10minutemail.co.uk", "20minutemail.com", "tempmail.com", "temp-mail.org",
  "temp-mail.io", "tempmail.net", "tempmailo.com", "tempmail.dev", "tempr.email", "tmpmail.org", "tmpmail.net", "tmail.ws",
  "throwawaymail.com", "trashmail.com", "trashmail.net", "trashmail.de", "trash-mail.com", "yopmail.com", "yopmail.net",
  "yopmail.fr", "cool.fr.nf", "jetable.org", "getnada.com", "nada.email", "dispostable.com", "maildrop.cc", "mailnesia.com",
  "mintemail.com", "mohmal.com", "mytemp.email", "emailondeck.com", "fakeinbox.com", "fakemail.net", "fakemailgenerator.com",
  "spamgourmet.com", "spambox.us", "mailcatch.com", "inboxkitten.com", "burnermail.io", "moakt.com", "emailfake.com",
  "harakirimail.com", "mailpoof.com", "33mail.com", "getairmail.com", "dropmail.me", "1secmail.com", "1secmail.net",
  "1secmail.org", "linshiyouxiang.net", "minuteinbox.com", "discard.email", "discardmail.com", "spamdecoy.net",
  "mail.tm", "mailsac.com", "mailtemp.net", "tempail.com", "tempinbox.com", "trbvm.com", "wegwerfmail.de", "einrot.com",
  "emltmp.com", "luxusmail.org", "byom.de", "mvrht.net", "anonbox.net", "mailforspam.com", "spamex.com", "incognitomail.org",
]);

// Common slips of the finger, so we can say "Did you mean ...?".
const TYPOS = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gmali.com": "gmail.com", "gnail.com": "gmail.com",
  "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmaill.com": "gmail.com", "gmail.om": "gmail.com",
  "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com", "hotmail.co": "hotmail.com", "hotmail.con": "hotmail.com", "hotmal.com": "hotmail.com",
  "outlok.com": "outlook.com", "outlook.co": "outlook.com", "outlook.con": "outlook.com", "outllok.com": "outlook.com",
  "yahooo.com": "yahoo.com", "yaho.com": "yahoo.com", "yahoo.co": "yahoo.com", "yahoo.con": "yahoo.com", "yhoo.com": "yahoo.com",
  "iclod.com": "icloud.com", "icloud.co": "icloud.com", "icoud.com": "icloud.com", "icloud.con": "icloud.com",
};

// Asks Cloudflare's public DNS whether the domain accepts email.
// Returns true / false, or null when DNS couldn't be reached (we then let it through
// rather than block a real person because of a network hiccup).
async function receivesMail(domain, fetcher = fetch) {
  const ask = async (type) => {
    const r = await fetcher(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) throw new Error("dns " + r.status);
    return r.json();
  };
  try {
    const mx = await ask("MX");
    if (mx.Status === 3) return false; // the domain doesn't exist
    if (mx.Status !== 0) return null;
    const hosts = (mx.Answer || []).filter((a) => a.type === 15).map((a) => String(a.data).split(/\s+/).pop().replace(/\.$/, ""));
    // "Null MX" (RFC 7505): the domain says outright that it takes no email.
    if (hosts.length) return hosts.some((h) => h && h !== ".");
    // No MX: mail falls back to the domain's own address (RFC 5321), so accept it if it has one.
    const a = await ask("A");
    return a.Status === 0 && (a.Answer || []).some((x) => x.type === 1);
  } catch {
    return null;
  }
}

const WRONG = "Use an email address you really check, from a service like Gmail, Outlook, Yahoo or iCloud.";

// Returns null when the email is fine, or { error } with a friendly message.
export async function checkSignupEmail(email, { rule = RULE, fetcher } = {}) {
  const domain = email.slice(email.lastIndexOf("@") + 1);
  if (TYPOS[domain]) {
    const fix = email.slice(0, email.lastIndexOf("@") + 1) + TYPOS[domain];
    return { error: `Check your email address. Did you mean ${fix}?`, suggest: fix };
  }
  if (PROVIDERS.has(domain)) return null;
  if (PLACEHOLDER.has(domain) || RESERVED_TLD.test(domain) || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return { error: WRONG };
  if (DISPOSABLE.has(domain)) return { error: "Temporary inboxes can't be used. " + WRONG };
  if (rule === "providers") return { error: WRONG };
  const ok = await receivesMail(domain, fetcher);
  if (ok === false) return { error: `${domain} doesn't receive email. ` + WRONG };
  return null;
}
