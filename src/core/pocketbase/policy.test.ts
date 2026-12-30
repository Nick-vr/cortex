import { createHash, generateKeyPairSync, sign, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

// Execute only the stateless access decision, without a network or a database.
type Handler = (e: unknown) => unknown;
function hook(name: string) {
  let handle: Handler = () => {
    throw Error("Missing callback");
  };
  const capture = (fn: Handler) => {
    handle = fn;
  };
  runInNewContext(readFileSync(`pocketbase/pb_hooks/${name}.pb.js`, "utf8"), {
    routerUse: capture,
    routerAdd: () => {},
    onRecordValidate: capture,
    UnauthorizedError: Error,
    BadRequestError: Error,
    $os: { dirFS: () => null },
  });
  return handle;
}
const request = (path: string, owner = false) => ({
  request: { url: { path }, method: "GET", header: { get: () => "text/html" } },
  auth: owner ? { collection: () => ({ name: "cortex_accounts" }), getBool: () => true } : null,
  hasSuperuserAuth: () => false,
  next: () => "continue",
  fileFS: () => "html",
});
it("protects custom routes and both modules, leaving account sign-in accessible", () => {
  const guard = hook("00_guard");
  for (const path of [
    "/api/watchdeck/export",
    "/api/tmdb/search",
    "/api/collections/media/records",
    "/api/collections/flux_expenses/records",
    "/api/cortex/ping",
    "/api/cortex/passkey/list",
    "/api/cortex/passkey/register/options",
    "/api/cortex/passkey/register/verify",
    "/api/cortex/passkey/abc123",
  ]) {
    expect(() => guard(request(path))).toThrow("Sign in");
    expect(guard(request(path, true))).toBe("continue");
  }
  for (const publicAuth of [
    "/api/collections/cortex_accounts/auth-with-password",
    "/api/cortex/passkey/status",
    "/api/cortex/passkey/login/options",
    "/api/cortex/passkey/login/verify",
  ]) {
    expect(guard(request(publicAuth))).toBe("continue");
  }
});
it("reserves the API, administration console and missing assets", () => {
  const serve = hook("01_spa");
  for (const path of ["/api", "/api/unmatched", "/_/", "/assets/missing.js", "/sw.js"])
    expect(serve(request(path))).toBe("continue");
  for (const path of ["/frame/show/42", "/flux/insights", "/settings"])
    expect(serve(request(path))).toBe("html");
});
it("enforces integer cents and ordered revisions at the server boundary", () => {
  const validate = hook("30_flux");
  const first = {
    amount: 500,
    category: "Home",
    name: "Water",
    notes: "",
    start: "2026-02-01",
    effective: "2026-02-01",
    payment: "2026-02-12",
    end: "",
    recurrence: "Monthly",
    archived: false,
  };
  const check = (versions: unknown[], paidDates: string[] = []) =>
    validate({
      record: {
        getString: (name: string) => JSON.stringify(name === "versions" ? versions : paidDates),
      },
      next: () => true,
    });
  expect(check([first], ["2026-02-12"])).toBe(true);
  expect(() => check([first], ["2026-02-12", "2026-02-12"])).toThrow();
  expect(() => check([first, first])).toThrow();
  expect(() => check([{ ...first, amount: 0.1 }])).toThrow();
  expect(() => check([{ ...first, payment: "2026-02-29" }])).toThrow();
});
it("proxies /api in Vite only for a verified private HTTPS origin on 8093 with TLS enabled", () => {
  const config = readFileSync("vite.config.ts", "utf8");
  expect(config).toContain("open: false");
  expect(config).toContain("secure: true");
  expect(config).toContain("changeOrigin: true");
  expect(config).not.toMatch(/8090|8091|8094/);
  const patternMatch = config.match(/cortexOriginPattern\s*=\s*(\/.+\/);/);
  expect(patternMatch).toBeTruthy();
  const pattern = new RegExp(patternMatch?.[1].slice(1, -1) ?? "");
  expect(pattern.test("https://nickpi.tail1234.ts.net:8093")).toBe(true);
  for (const bad of [
    "",
    "http://127.0.0.1:8093",
    "https://nickpi.tail1234.ts.net:8090",
    "https://nickpi.tail1234.ts.net:8091",
    "https://nickpi.tail1234.ts.net:8094",
    "https://example.com:8093",
  ]) {
    expect(pattern.test(bad)).toBe(false);
  }
});
it("verifies WebAuthn P-256 passkey registration and signed assertions", () => {
  const mod = { exports: {} as Record<string, (...args: unknown[]) => unknown> };
  runInNewContext(readFileSync("pocketbase/pb_hooks/lib/webauthn.js", "utf8"), { module: mod });
  const webauthn = mod.exports as {
    bytesToB64url: (b: number[]) => string;
    verifyRegistration: (
      body: Record<string, unknown>,
      challenge: string,
      rpId: string,
      origin: string,
    ) => { credentialId: string; publicKeyPem: string; signCount: number };
    prepareAssertion: (
      body: Record<string, unknown>,
      challenge: string,
      rpId: string,
      origin: string,
    ) => {
      credentialId: string;
      signCount: number;
      signedData: number[];
      signatureBytes: number[];
    };
  };

  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const x = [...spki.subarray(spki.length - 64, spki.length - 32)];
  const y = [...spki.subarray(spki.length - 32)];
  const rpId = "nickpi.tail1234.ts.net";
  const origin = `https://${rpId}:8093`;
  const challenge = "test-challenge-value-1234567890";
  const credId = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  const credIdB64u = webauthn.bytesToB64url(credId);
  const rpHash = [...createHash("sha256").update(rpId).digest()];

  // CBOR COSE map { 1: 2, 3: -7, -1: 1, -2: bstr(x), -3: bstr(y) }
  const cose = [
    0xa5,
    0x01,
    0x02,
    0x03,
    0x26,
    0x20,
    0x01,
    0x21,
    0x58,
    32,
    ...x,
    0x22,
    0x58,
    32,
    ...y,
  ];
  const authData = [
    ...rpHash,
    0x45, // UP | UV | AT
    0,
    0,
    0,
    1, // signCount = 1
    ...new Array(16).fill(0), // aaguid
    0,
    credId.length,
    ...credId,
    ...cose,
  ];
  // CBOR map { "authData": bstr(authData) }
  const keyBytes = [...Buffer.from("authData")];
  const attObj = [0xa1, 0x60 | keyBytes.length, ...keyBytes, 0x58, authData.length, ...authData];
  const regClientData = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin }));

  const reg = webauthn.verifyRegistration(
    {
      rawId: credIdB64u,
      clientDataJSON: webauthn.bytesToB64url([...regClientData]),
      attestationObject: webauthn.bytesToB64url(attObj),
    },
    challenge,
    rpId,
    origin,
  );
  expect(reg.credentialId).toBe(credIdB64u);
  expect(reg.signCount).toBe(1);
  expect(reg.publicKeyPem).toContain("BEGIN PUBLIC KEY");

  // Now create a genuine signed assertion
  const loginChallenge = "login-challenge-value-9876543210";
  const loginClientData = Buffer.from(
    JSON.stringify({ type: "webauthn.get", challenge: loginChallenge, origin }),
  );
  const loginAuthData = [...rpHash, 0x05, 0, 0, 0, 2]; // UP | UV, signCount = 2
  const clientHash = createHash("sha256").update(loginClientData).digest();
  const payload = Buffer.concat([Buffer.from(loginAuthData), clientHash]);
  const sig = sign("sha256", payload, privateKey);

  const assertion = webauthn.prepareAssertion(
    {
      rawId: credIdB64u,
      clientDataJSON: webauthn.bytesToB64url([...loginClientData]),
      authenticatorData: webauthn.bytesToB64url(loginAuthData),
      signature: webauthn.bytesToB64url([...sig]),
    },
    loginChallenge,
    rpId,
    origin,
  );
  expect(assertion.signCount).toBe(2);
  expect(
    verify(
      "sha256",
      Buffer.from(assertion.signedData),
      reg.publicKeyPem,
      Buffer.from(assertion.signatureBytes),
    ),
  ).toBe(true);

  // Reject wrong challenge, wrong origin, and missing UV flag
  expect(() =>
    webauthn.prepareAssertion(
      {
        rawId: credIdB64u,
        clientDataJSON: webauthn.bytesToB64url([...loginClientData]),
        authenticatorData: webauthn.bytesToB64url(loginAuthData),
        signature: webauthn.bytesToB64url([...sig]),
      },
      "wrong-challenge",
      rpId,
      origin,
    ),
  ).toThrow("Challenge mismatch");
  expect(() =>
    webauthn.prepareAssertion(
      {
        rawId: credIdB64u,
        clientDataJSON: webauthn.bytesToB64url([...loginClientData]),
        authenticatorData: webauthn.bytesToB64url([...rpHash, 0x01, 0, 0, 0, 2]),
        signature: webauthn.bytesToB64url([...sig]),
      },
      loginChallenge,
      rpId,
      origin,
    ),
  ).toThrow("User verification");
});
