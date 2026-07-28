import assert from "node:assert/strict";
import { getUserInitials } from "../lib/user-initials";

assert.equal(getUserInitials("Ada Lovelace", null), "AL");
assert.equal(getUserInitials("Madonna", null), "MA");
assert.equal(getUserInitials(null, "kopher@example.com"), "KO");
assert.equal(getUserInitials(null, null), "?");
console.log("user-initials ok");
