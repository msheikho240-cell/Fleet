/** Deep links that open the phone's navigation apps. */

interface Place {
  lat?: number | null;
  lng?: number | null;
  address: string;
  postcode: string;
}

function q(p: Place) {
  return p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : `${p.address}, ${p.postcode}`;
}

export function googleMapsLink(p: Place) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q(p))}&travelmode=driving`;
}

export function wazeLink(p: Place) {
  return p.lat != null && p.lng != null
    ? `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(`${p.address}, ${p.postcode}`)}&navigate=yes`;
}

export function appleMapsLink(p: Place) {
  return `https://maps.apple.com/?daddr=${encodeURIComponent(q(p))}&dirflg=d`;
}

/** Whole remaining route in Google Maps (it allows up to 9 stops in between). */
export function googleRouteLink(stops: Place[]) {
  if (stops.length === 0) return null;
  const list = stops.slice(0, 10);
  const dest = list[list.length - 1];
  const waypoints = list.slice(0, -1).map(q).join("|");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q(dest))}${
    waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ""
  }&travelmode=driving`;
}

export function smsLink(phone: string, body: string) {
  return `sms:${phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(body)}`;
}
