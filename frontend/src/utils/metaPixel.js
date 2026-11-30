export function trackMetaPurchase({ eventId, value, currency = "USD" }) {
  if (!eventId || !Number.isFinite(Number(value))) return;

  const dedupeKey = `meta_purchase_${eventId}`;
  try {
    if (sessionStorage.getItem(dedupeKey)) return;
  } catch {
    // Tracking should not prevent a customer from completing the order.
  }

  if (typeof window === "undefined" || typeof window.fbq !== "function") {
    return;
  }

  window.fbq(
    "track",
    "Purchase",
    { value: Number(value), currency },
    { eventID: String(eventId) },
  );

  try {
    sessionStorage.setItem(dedupeKey, "1");
  } catch {
    // The purchase event was queued; storage is only used to prevent duplicates.
  }
}
