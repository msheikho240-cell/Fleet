import { randomInt } from "crypto";

// No 0/O, 1/l/I: easy to read out over the phone
const CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** A temporary password to hand to a new admin, e.g. "Kp7m-Qx3t-Wa9z". */
export function tempPassword(): string {
  const block = () => Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join("");
  return `${block()}-${block()}-${block()}`;
}
