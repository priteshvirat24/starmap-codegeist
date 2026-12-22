// Demo universe: "Lumen Commerce", a fictional e-commerce SaaS company.
// Every company, customer org and person here is invented.
//
// Keys are placeholders ('EP-n' epics, 'IS-n' issues, 'RQ-n' customer requests);
// the seeder maps them to real Jira keys. Dates are relative to DEMO_NOW so the
// story (one dark goal, one stale goal, strays to heal) holds whenever it is seeded.
//
// Story: alignment was ~80% until an incident sprint in week 6 pulled the team
// onto firefighting. Work kept shipping but stopped being linked to goals, the
// support goal lost all its work, and mobile work stalled. Today: 60%.

export const DEMO_NOW = '2026-12-22T09:00:00Z';

const DAY = 86400000;
const ago = (days, hour = 9) => {
  const d = new Date(new Date(DEMO_NOW).getTime() - days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

const goals = [
  {
    id: 'g-checkout',
    name: 'Cut checkout drop-off 20%',
    description:
      'Fewer shoppers abandon the cart between basket and order confirmation. Speed up the checkout page, cut form fields, ' +
      'offer express wallet payment and show shipping costs before the payment step.',
    status: 'On track',
    owner: 'Maya Okafor',
    targetDate: '2027-03-31',
    source: 'starmap',
  },
  {
    id: 'g-support',
    name: 'Reduce support load 30%',
    description:
      'Cut the contact rate for the support desk. Most contacts ask about refunds, returns and where an order is, so shoppers ' +
      'should be able to self-serve a refund, print a return label and track an order without writing to support agents.',
    status: 'On track',
    owner: 'Daniel Reyes',
    targetDate: '2027-06-30',
    source: 'starmap',
  },
  {
    id: 'g-mobile',
    name: 'Grow mobile conversion',
    description:
      'Raise the conversion rate in the iOS and Android shopping apps. Faster app product pages, smoother app onboarding, ' +
      'push notifications for price drops and native app sign-in.',
    status: 'On track',
    owner: 'Priya Natarajan',
    targetDate: '2027-04-30',
    source: 'starmap',
  },
  {
    id: 'g-reliability',
    name: '99.95% platform uptime',
    description:
      'Keep the storefront platform available during peak traffic. Fewer incidents and outages, faster detection with ' +
      'monitoring and alerting, database failover, on-call runbooks and latency budgets for the platform services.',
    status: 'On track',
    owner: 'Tomas Lindqvist',
    targetDate: '2027-12-31',
    source: 'starmap',
  },
];

const epics = [
  {
    key: 'EP-1',
    summary: 'One-page checkout redesign',
    description: 'Collapse the four-step checkout into a single page with inline validation so fewer carts are abandoned.',
    goalIds: ['g-checkout'],
    status: 'In Progress',
    updated: ago(1),
  },
  {
    key: 'EP-2',
    summary: 'Express wallet payments',
    description: 'Offer Apple Pay, Google Pay and saved cards as express payment options at the top of checkout.',
    goalIds: ['g-checkout'],
    status: 'In Progress',
    updated: ago(3),
  },
  {
    key: 'EP-3',
    summary: 'Mobile app product pages',
    description: 'Rebuild product pages in the iOS and Android apps for speed: image lazy loading, native variant pickers.',
    goalIds: ['g-mobile'],
    status: 'In Progress',
    updated: ago(19),
  },
  {
    key: 'EP-4',
    summary: 'Observability and alerting',
    description: 'Service-level monitoring dashboards and paging alerts so incidents are detected before shoppers notice.',
    goalIds: ['g-reliability'],
    status: 'In Progress',
    updated: ago(2),
  },
  {
    key: 'EP-5',
    summary: 'Database failover',
    description: 'Automatic failover for the orders database cluster with a tested recovery runbook.',
    goalIds: ['g-reliability'],
    status: 'In Progress',
    updated: ago(4),
  },
  {
    key: 'EP-6',
    summary: 'Self-serve refunds v1',
    description: 'Shoppers can request a refund for an order from their account page instead of contacting support.',
    goalIds: ['g-support'],
    status: 'Done',
    updated: ago(70),
    outcome: 'Cut refund tickets 18%',
  },
  {
    key: 'EP-7',
    summary: 'Order status notifications',
    description: 'Email and SMS updates when an order ships, is out for delivery and is delivered, with a tracking link.',
    goalIds: ['g-support'],
    status: 'Done',
    updated: ago(55),
    outcome: "Cut 'where is my order' tickets 22%",
  },
  {
    key: 'EP-8',
    summary: 'Incident sprint follow-ups',
    description: 'Action items from the November incident sprint postmortems: outages, paging gaps and failover drills.',
    goalIds: [],
    status: 'In Progress',
    updated: ago(1),
  },
  {
    key: 'EP-9',
    summary: 'Guest checkout for app shoppers',
    description: 'Shoppers abandon the cart when forced to register at checkout. Allow guest checkout in the mobile apps.',
    goalIds: [],
    status: 'To Do',
    updated: ago(6),
  },
];

// [key, epicKey, summary, description, goalIds, status, assignee, daysAgo]
const I = (key, epicKey, summary, description, goalIds, status, assignee, days) => ({
  key,
  summary,
  description,
  epicKey,
  goalIds,
  status,
  assignee,
  updated: ago(days, 8 + (Number(key.split('-')[1]) % 9)),
});

const issues = [
  // EP-1 one-page checkout (aligned via epic)
  I('IS-1', 'EP-1', 'Single-page checkout layout', 'Merge address, shipping and payment steps into one checkout page.', [], 'In Progress', 'Maya Okafor', 1),
  I('IS-2', 'EP-1', 'Inline address validation', 'Validate postcode and street as the shopper types to stop form errors.', [], 'In Progress', 'Leo Brandt', 2),
  I('IS-3', 'EP-1', 'Show shipping cost before payment', 'Display shipping cost in the basket summary before the payment step.', [], 'To Do', 'Maya Okafor', 5),
  I('IS-4', 'EP-1', 'Remove optional phone field', 'Phone number is optional; drop it from the checkout form.', [], 'To Do', 'Leo Brandt', 6),
  I('IS-5', 'EP-1', 'Persist cart across sessions', 'Keep basket contents when a shopper returns on another device.', [], 'In Progress', 'Hana Sato', 3),
  I('IS-49', 'EP-1', 'Autofill address from postcode', 'Look up the street from the postcode to save typing.', [], 'In Progress', 'Leo Brandt', 2),
  I('IS-50', 'EP-1', 'Sticky order summary on scroll', 'Keep the order total visible while the shopper scrolls the form.', [], 'To Do', 'Hana Sato', 4),
  I('IS-6', 'EP-1', 'Checkout funnel analytics events', 'Emit step events so we can measure drop-off per checkout step.', [], 'Done', 'Hana Sato', 12),
  // EP-2 express wallets (aligned via epic)
  I('IS-7', 'EP-2', 'Apple Pay button on cart page', 'Add the Apple Pay express button above the cart total.', [], 'In Progress', 'Omar Haddad', 2),
  I('IS-8', 'EP-2', 'Google Pay tokenisation', 'Integrate Google Pay tokens with the payment gateway.', [], 'In Progress', 'Omar Haddad', 4),
  I('IS-9', 'EP-2', 'Saved card selector', 'Let returning shoppers pick a saved card in one tap.', [], 'To Do', 'Leo Brandt', 7),
  I('IS-10', 'EP-2', 'Wallet payment sandbox tests', 'End-to-end tests for express wallet payments in sandbox.', [], 'Done', 'Omar Haddad', 15),
  // EP-3 mobile product pages (aligned via epic, stale)
  I('IS-11', 'EP-3', 'Lazy-load product images in app', 'Load product gallery images on scroll in the iOS and Android apps.', [], 'In Progress', 'Priya Natarajan', 19),
  I('IS-12', 'EP-3', 'Native variant picker', 'Replace the web view size and colour picker with a native component.', [], 'In Progress', 'Kenji Mori', 22),
  I('IS-13', 'EP-3', 'App product page skeleton screens', 'Show skeleton placeholders while the app product page loads.', [], 'To Do', 'Kenji Mori', 25),
  I('IS-14', 'EP-3', 'Cache product data offline', 'Cache recently viewed products in the app for offline browsing.', [], 'To Do', 'Priya Natarajan', 28),
  I('IS-15', 'EP-3', 'App product page performance baseline', 'Measure app product page load time on mid-range Android phones.', [], 'Done', 'Kenji Mori', 30),
  // EP-4 observability (aligned via epic)
  I('IS-16', 'EP-4', 'Checkout service SLO dashboard', 'Latency and error-rate dashboard for the checkout API.', [], 'In Progress', 'Tomas Lindqvist', 1),
  I('IS-17', 'EP-4', 'Page on-call for 5xx spikes', 'Alert the on-call engineer when 5xx rate exceeds 1% for 5 minutes.', [], 'In Progress', 'Aisha Bello', 2),
  I('IS-18', 'EP-4', 'Trace sampling for payment calls', 'Distributed tracing on payment gateway calls.', [], 'To Do', 'Aisha Bello', 6),
  I('IS-19', 'EP-4', 'Synthetic storefront probes', 'Probe the storefront home and search pages every minute from three regions.', [], 'To Do', 'Tomas Lindqvist', 8),
  I('IS-51', 'EP-4', 'Error budget burn alerts', 'Alert when the monthly error budget burns faster than planned.', [], 'In Progress', 'Aisha Bello', 3),
  I('IS-52', 'EP-4', 'Log retention for incident review', 'Keep request logs for 30 days to support incident reviews.', [], 'To Do', 'Tomas Lindqvist', 7),
  I('IS-20', 'EP-4', 'Retire legacy Nagios checks', 'Remove the old Nagios checks replaced by the new monitoring.', [], 'Done', 'Aisha Bello', 14),
  // EP-5 failover (aligned via epic)
  I('IS-21', 'EP-5', 'Promote replica automatically', 'Automatic replica promotion when the primary orders database fails health checks.', [], 'In Progress', 'Sven Aalto', 3),
  I('IS-22', 'EP-5', 'Failover drill in staging', 'Run a timed failover drill in staging and record recovery time.', [], 'To Do', 'Sven Aalto', 5),
  I('IS-23', 'EP-5', 'Connection pool retry on failover', 'Application connection pools reconnect cleanly after failover.', [], 'In Progress', 'Tomas Lindqvist', 4),
  // EP-6 / EP-7 finished support work (evidence for the dark goal)
  I('IS-24', 'EP-6', 'Refund request form in account page', 'Shoppers request a refund for eligible orders from My Orders.', [], 'Done', 'Rosa Jimenez', 72),
  I('IS-25', 'EP-6', 'Auto-approve refunds under $50', 'Approve small refund requests automatically.', [], 'Done', 'Rosa Jimenez', 71),
  I('IS-26', 'EP-7', 'Shipment tracking emails', 'Send carrier tracking links when an order ships.', [], 'Done', 'Ben Carter', 56),

  // EP-8 incident sprint follow-ups: epic unlinked; two children linked by hand, the rest are strays
  I('IS-27', 'EP-8', 'Postmortem: checkout outage Nov 14', 'Write up timeline and follow-ups from the checkout outage.', ['g-reliability'], 'In Progress', 'Aisha Bello', 1),
  I('IS-28', 'EP-8', 'Add paging for queue backlog', 'Page on-call when the order events queue backlog grows.', ['g-reliability'], 'In Progress', 'Sven Aalto', 2),
  I('IS-29', 'EP-8', 'Rate limit bot traffic at edge', 'Throttle scraper bots that caused CPU saturation during the incident.', [], 'In Progress', 'Sven Aalto', 1),
  I('IS-30', 'EP-8', 'Runbook for cache stampede', 'Document mitigation steps for cache stampedes after deploys.', [], 'To Do', 'Tomas Lindqvist', 3),
  I('IS-31', 'EP-8', 'Circuit breaker on inventory service', 'Stop inventory timeouts from cascading into checkout.', [], 'In Progress', 'Aisha Bello', 2),
  I('IS-32', 'EP-8', 'Capacity plan for holiday peak', 'Load test and scale plan for the holiday traffic peak.', [], 'To Do', 'Sven Aalto', 4),

  // Loose issues already linked directly
  I('IS-33', null, 'Coupon code field collapsed by default', 'Hide the coupon field behind a link so shoppers do not leave checkout to hunt for codes.', ['g-checkout'], 'In Progress', 'Hana Sato', 2),
  I('IS-34', null, 'Uptime status page', 'Public status page fed by monitoring so outages are communicated.', ['g-reliability'], 'To Do', 'Tomas Lindqvist', 5),

  // Loose strays the engine should heal on its own (clear vocabulary)
  I('IS-35', null, 'Reduce checkout page load time', 'The checkout page takes 4s to load; abandoned carts spike above 3s. Speed up checkout.', [], 'In Progress', 'Leo Brandt', 1),
  I('IS-36', null, 'Show delivery estimate in cart', 'Shoppers abandon the cart when shipping costs and delivery dates are unclear before payment.', [], 'To Do', 'Maya Okafor', 3),
  I('IS-37', null, 'Push notification for price drops', 'Send app push notifications when a wishlist item drops in price to lift app conversion.', [], 'To Do', 'Kenji Mori', 4),
  I('IS-38', null, 'Android app onboarding carousel', 'Shorter onboarding for new Android app installs; skip straight to shopping.', [], 'In Progress', 'Priya Natarajan', 2),
  I('IS-39', null, 'Alert on database replication lag', 'Monitoring alert when database replication lag exceeds 30s, ahead of failover.', [], 'In Progress', 'Sven Aalto', 1),
  I('IS-40', null, 'Latency budget for search service', 'Set a p95 latency budget and alerting for the platform search service.', [], 'To Do', 'Aisha Bello', 6),
  I('IS-41', null, 'Native sign-in with Apple in iOS app', 'Native app sign-in on iOS to cut login friction in the shopping app.', [], 'To Do', 'Kenji Mori', 5),
  I('IS-42', null, 'Express wallet payment on product page', 'Offer express wallet payment straight from the product page to skip checkout steps.', [], 'To Do', 'Omar Haddad', 3),
  I('IS-43', null, 'On-call runbook for payment gateway outages', 'Runbook for incidents where the payment gateway is down: failover to backup provider.', [], 'In Progress', 'Tomas Lindqvist', 2),

  // Ambiguous: could serve more than one goal (the engine should ask)
  I('IS-44', null, 'Faster page loads', 'Improve page speed across product pages and storefront.', [], 'To Do', 'Hana Sato', 4),
  I('IS-45', null, 'Wallet payments in the iOS app', 'Apple Pay in the iOS shopping app at checkout.', [], 'To Do', 'Omar Haddad', 5),

  // Genuinely unrelated to any goal
  I('IS-46', null, 'Upgrade office printer drivers', 'The second-floor printer needs new drivers for the latest macOS.', [], 'To Do', 'Ben Carter', 3),
  I('IS-47', null, 'Rename Slack channels', 'Rename team Slack channels to the new naming convention.', [], 'In Progress', 'Rosa Jimenez', 2),
  I('IS-48', null, 'Plan team offsite agenda', 'Draft the agenda and book a venue for the January offsite.', [], 'To Do', 'Daniel Reyes', 6),
];

// [key, summary, description, org, status, daysAgo, resolvedBy]
const R = (key, summary, description, org, status, days, resolvedBy = null) => ({
  key,
  summary,
  description,
  org,
  status,
  created: ago(days, 10),
  resolvedBy,
});

const requests = [
  // Refund status (support goal)
  R('RQ-1', 'Refund status not visible', 'We returned an item two weeks ago and cannot see the refund status anywhere.', 'Acme Retail', 'Resolved', 40, 'Rosa Jimenez'),
  R('RQ-2', 'Where is my refund', 'Shopper asks for refund status on order 5512; refund was approved last week.', 'Acme Retail', 'Resolved', 35, 'Rosa Jimenez'),
  R('RQ-3', 'Refund status for cancelled order', 'Shopper cancelled the order and wants to know the refund status.', 'Northwind Goods', 'Resolved', 33, 'Rosa Jimenez'),
  R('RQ-4', 'Customer cannot request refund online', 'Refund button missing for orders older than 30 days, so shoppers email support.', 'Harbor & Pine', 'Open', 30),
  R('RQ-5', 'Refund status stuck at pending', 'Refund shows pending for 10 days; shopper contacted support three times.', 'Acme Retail', 'Resolved', 28, 'Rosa Jimenez'),
  R('RQ-6', 'Refund status email never arrived', 'No email when the refund was issued, shopper opened a support ticket.', 'Bluebird Outfitters', 'Resolved', 26, 'Ben Carter'),
  R('RQ-7', 'Partial refund status unclear', 'Shopper received a partial refund and does not understand the refund status.', 'Acme Retail', 'Open', 20),
  R('RQ-8', 'Refund status for gift card orders', 'Refund status page does not cover gift card refunds.', 'Northwind Goods', 'Open', 15),
  R('RQ-9', 'Self-serve refund for damaged items', 'Shoppers want to self-serve a refund with a photo instead of contacting support.', 'Harbor & Pine', 'Resolved', 12, 'Rosa Jimenez'),
  R('RQ-10', 'Refund status not updated after return', 'Return received at warehouse but refund status still shows waiting.', 'Acme Retail', 'Open', 6),
  // Order tracking (support goal)
  R('RQ-11', 'Order tracking link broken', 'The order tracking link in the shipping email returns a 404.', 'Bluebird Outfitters', 'Resolved', 44, 'Ben Carter'),
  R('RQ-12', 'Where is my order', 'Shopper cannot find order tracking in their account and contacted support.', 'Northwind Goods', 'Resolved', 39, 'Ben Carter'),
  R('RQ-13', 'Order tracking shows no updates', 'Order tracking page has not updated in five days; shopper worried the order is lost.', 'Bluebird Outfitters', 'Resolved', 31, 'Ben Carter'),
  R('RQ-14', 'Order tracking for split shipments', 'Orders sent in two parcels only show one tracking number.', 'Acme Retail', 'Open', 27),
  R('RQ-15', 'Order tracking missing in app', 'Shoppers cannot see order tracking in My Orders, only in email.', 'Northwind Goods', 'Resolved', 22, 'Ben Carter'),
  R('RQ-16', 'Order tracking delivery date wrong', 'Estimated delivery date on order tracking was wrong by three days.', 'Bluebird Outfitters', 'Open', 18),
  R('RQ-17', 'Order tracking for international orders', 'International orders have no order tracking after customs.', 'Harbor & Pine', 'Open', 10),
  R('RQ-18', 'Order tracking not available for pickup', 'Click and collect orders show no order tracking status.', 'Bluebird Outfitters', 'Open', 4),
  // Return labels (support goal)
  R('RQ-19', 'Return label not generated', 'Shopper requested a return but the return label never arrived, so they wrote to support.', 'Harbor & Pine', 'Resolved', 37, 'Rosa Jimenez'),
  R('RQ-20', 'Print return label from account', 'Customers want to print a return label themselves without contacting support.', 'Harbor & Pine', 'Open', 29),
  R('RQ-21', 'Return label for exchange', 'No way to get a return label for a size exchange.', 'Acme Retail', 'Resolved', 24, 'Rosa Jimenez'),
  R('RQ-22', 'Return label expired', 'Return label expired before the shopper could post the parcel.', 'Northwind Goods', 'Open', 16),
  R('RQ-23', 'Return label QR code option', 'Shoppers without a printer want a QR code return label.', 'Harbor & Pine', 'Open', 9),
  R('RQ-24', 'Return label language', 'Return label instructions only in English for EU shoppers.', 'Bluebird Outfitters', 'Open', 7),
  R('RQ-25', 'Return label refund timing', 'Shopper asks when the refund starts after using the return label.', 'Harbor & Pine', 'Open', 3),
  // Checkout
  R('RQ-26', 'Payment declined at checkout', 'Cards declined on the checkout page with no clear message; cart abandoned.', 'Acme Retail', 'Resolved', 42, 'Omar Haddad'),
  R('RQ-27', 'Coupon code not applied at checkout', 'Discount coupon accepted but not applied to the checkout total.', 'Northwind Goods', 'Resolved', 34, 'Hana Sato'),
  R('RQ-28', 'Checkout asks for address twice', 'Billing and shipping address entered twice on checkout.', 'Bluebird Outfitters', 'Resolved', 25, 'Leo Brandt'),
  R('RQ-29', 'Apple Pay missing on checkout', 'Shoppers on Safari do not see Apple Pay at checkout.', 'Harbor & Pine', 'Open', 19),
  R('RQ-30', 'Checkout slow on Black Friday', 'Checkout page took over 8 seconds to load during the sale.', 'Acme Retail', 'Resolved', 28, 'Tomas Lindqvist'),
  R('RQ-31', 'Shipping cost surprise at checkout', 'Shipping cost only shown at the last checkout step; shoppers abandon.', 'Northwind Goods', 'Open', 11),
  R('RQ-32', 'Checkout session timeout', 'Checkout session expires while shoppers look for their card.', 'Bluebird Outfitters', 'Open', 8),
  // Mobile
  R('RQ-33', 'Android app crashes on product page', 'App crashes when opening a product with many variants on Android 13.', 'Acme Retail', 'Resolved', 38, 'Kenji Mori'),
  R('RQ-34', 'iOS app login loop', 'iOS app keeps returning to the sign-in screen.', 'Northwind Goods', 'Resolved', 32, 'Kenji Mori'),
  R('RQ-35', 'App images slow to load', 'Product images in the iOS app load slowly on mobile data.', 'Bluebird Outfitters', 'Open', 21),
  R('RQ-36', 'Push notifications not arriving', 'Android app push notifications for promotions never arrive.', 'Harbor & Pine', 'Open', 14),
  R('RQ-37', 'App wishlist not syncing', 'Wishlist in the Android app does not sync with the website.', 'Acme Retail', 'Open', 9),
  R('RQ-38', 'Dark mode in iOS app', 'Shoppers ask for dark mode in the iOS app.', 'Northwind Goods', 'Open', 5),
  // Misc
  R('RQ-39', 'Invoice PDF missing VAT number', 'B2B shoppers need the VAT number printed on invoice PDFs.', 'Harbor & Pine', 'Open', 13),
  R('RQ-40', 'Bulk export of product catalog', 'Merchant wants a CSV export of the full product catalog.', 'Northwind Goods', 'Open', 2),
];

export const DEMO = { goals, epics, issues, requests };

// 90 days of alignment history ending at DEMO_NOW, for the time-lapse.
// Weeks 0-5: healthy (~80%). Week 6: incident sprint, alignment falls ~22 points
// and the support goal goes dark. Since then: slow drift down to today's ~58%,
// with mobile work going stale over the last three weeks.
function buildHistory() {
  const out = [];
  const end = new Date(DEMO_NOW);
  const TOTAL = 90;
  for (let i = 0; i < TOTAL; i++) {
    const daysAgo = TOTAL - 1 - i;
    const date = new Date(end.getTime() - daysAgo * DAY).toISOString().slice(0, 10);
    const wobble = Math.round(Math.sin(i * 1.7) * 1.5 + Math.sin(i * 0.45) * 1);
    let score;
    if (i < 38) score = 80 + wobble; // healthy
    else if (i < 45) score = Math.round(80 - ((i - 37) / 7) * 20) + (i === 44 ? 0 : wobble); // incident sprint
    else score = Math.round(62 - ((i - 45) / (TOTAL - 1 - 45)) * 2) + (i === TOTAL - 1 ? 0 : wobble);
    if (i === TOTAL - 1) score = 60; // matches analyze(DEMO) today
    const goalStates = {
      'g-checkout': 'lit',
      'g-support': i < 41 ? 'lit' : 'dark',
      'g-mobile': i < TOTAL - 21 ? 'lit' : 'atRisk',
      'g-reliability': i >= 38 && i < 46 ? 'atRisk' : 'lit',
    };
    out.push({ date, score, goals: goalStates });
  }
  return out;
}

export const DEMO_HISTORY = buildHistory();
