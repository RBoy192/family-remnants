// The holiday sale on Plus. Everything about it lives in this one object: change the amount, months or end time here.
// It switches itself off after `endsAt` (the server checks the clock on every request), so nothing needs deploying when it ends.
// To run another sale later, edit these values (or set both `amountOff` values to 0 to turn it off).
export const SALE = {
  id: "holiday2026",                       // part of the Stripe coupon name; change it for a new sale
  name: "Christmas, Boxing Day and New Year sale",
  amountOff: { month: 500, year: 3000 },   // cents off: monthly plan for its first `months` months, yearly plan on its first (only) payment
  months: 3,
  endsAt: "2027-01-03T00:00:00Z",          // the end of January 2, 2027 (UTC)
  endLabel: "January 2",
};

export const saleActive = (now = Date.now()) => (SALE.amountOff.month > 0 || SALE.amountOff.year > 0) && now < Date.parse(SALE.endsAt);
export const salePrice = (cents, interval) => Math.max(0, cents - SALE.amountOff[interval]);
export const money = (cents) => "$" + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
export const saleCouponId = (interval) => "sale-" + SALE.id + "-" + interval + "-" + SALE.amountOff[interval] + (interval === "month" ? "x" + SALE.months : "");

// Whole days left, as words ("Ends January 2 · 8 days left"), worked out on the server for the first paint.
export function saleLeft(now = Date.now()) {
  const ms = Date.parse(SALE.endsAt) - now;
  const d = Math.ceil(ms / 86400000);
  return d <= 1 ? "last day" : d + " days left";
}

export const SALE_CSS = `.salebar{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;justify-content:center;text-align:center;border:1px solid var(--gold);background:var(--paper);color:var(--ink);border-radius:10px;padding:10px 16px;margin:0 0 16px;font:500 .95rem/1.35 Inter,system-ui,sans-serif}.salebar[hidden]{display:none}.salebar b{font:600 1.05rem "Source Serif 4",Georgia,serif}.salebar b em{font-style:normal;color:var(--gold)}.salebar span{color:var(--muted);font-size:.88rem}.was{text-decoration:line-through;text-decoration-thickness:1.5px;color:var(--muted);font-weight:500}`;

// Hides itself in the browser too if the page was cached past the end time.
export function saleBanner(now = Date.now()) {
  if (!saleActive(now)) return "";
  return `<div class="salebar" data-i18n-skip role="note" data-end="${SALE.endsAt}"><b>${SALE.name}: <em>${money(SALE.amountOff.month)} off monthly, ${money(SALE.amountOff.year)} off yearly</em></b><span>Monthly Plus: ${money(SALE.amountOff.month)} off for your first ${SALE.months} months. Yearly Plus: ${money(SALE.amountOff.year)} off your first year. Ends ${SALE.endLabel} · <i data-left>${saleLeft(now)}</i></span></div><script>(function(){var b=document.querySelector(".salebar[data-end]");if(!b)return;var e=Date.parse(b.dataset.end),l=b.querySelector("[data-left]");function t(){var m=e-Date.now();if(m<=0){b.hidden=true;return}var d=Math.ceil(m/864e5);l.textContent=d<=1?"last day":d+" days left"}t();setInterval(t,6e4)})()</script>`;
}
