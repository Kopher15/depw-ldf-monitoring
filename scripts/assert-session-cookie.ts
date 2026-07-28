import assert from "node:assert/strict";
import { stripSessionCookiePersistence } from "../lib/auth/session-cookie";

const persistent =
  "authjs.session-token=abc; Path=/; HttpOnly; Max-Age=2592000; Expires=Wed, 01 Jan 2030 00:00:00 GMT";
const stripped = stripSessionCookiePersistence(persistent);
assert.equal(/Max-Age=/i.test(stripped), false);
assert.equal(/Expires=/i.test(stripped), false);
assert.match(stripped, /authjs\.session-token=abc/);

const deleted = "authjs.session-token=; Path=/; Max-Age=0";
assert.equal(stripSessionCookiePersistence(deleted), deleted);
console.log("session-cookie ok");
