import type { RecordModel } from "pocketbase";
import { apiFetch, pb } from "../pocketbase/client";

export interface PasskeyItem {
  id: string;
  label: string;
  created: string;
  lastUsedAt: string | null;
}

interface LoginOptionsResponse {
  challenge: string;
  rpId: string;
  timeout: number;
  userVerification: UserVerificationRequirement;
  allowCredentials: { type: "public-key"; id: string }[];
}

interface RegisterOptionsResponse {
  challenge: string;
  rp: { name: string; id: string };
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: PublicKeyCredentialParameters[];
  timeout: number;
  attestation: AttestationConveyancePreference;
  authenticatorSelection: AuthenticatorSelectionCriteria;
  excludeCredentials: { type: "public-key"; id: string }[];
}

export function supportsPasskeys() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials?.create === "function" &&
    typeof navigator.credentials?.get === "function"
  );
}

function fromBase64Url(input: string): ArrayBuffer {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function getPasskeyStatus(): Promise<boolean> {
  if (!supportsPasskeys()) return false;
  try {
    const res = await apiFetch<{ available: boolean }>("/api/cortex/passkey/status", {
      timeoutMs: 6000,
    });
    return res.available === true;
  } catch {
    return false;
  }
}

export async function loginWithPasskey(): Promise<void> {
  const opts = await apiFetch<LoginOptionsResponse>("/api/cortex/passkey/login/options", {
    method: "POST",
  });
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rpId: opts.rpId,
      timeout: opts.timeout,
      userVerification: opts.userVerification,
      allowCredentials: opts.allowCredentials.map((c) => ({
        type: "public-key",
        id: fromBase64Url(c.id),
      })),
    },
  })) as PublicKeyCredential | null;

  if (!credential) throw new Error("Fingerprint sign-in cancelled.");
  const response = credential.response as AuthenticatorAssertionResponse;
  const auth = await apiFetch<{ token: string; record: RecordModel }>(
    "/api/cortex/passkey/login/verify",
    {
      method: "POST",
      body: {
        challenge: opts.challenge,
        id: credential.id,
        rawId: toBase64Url(credential.rawId),
        clientDataJSON: toBase64Url(response.clientDataJSON),
        authenticatorData: toBase64Url(response.authenticatorData),
        signature: toBase64Url(response.signature),
      },
    },
  );
  pb.authStore.save(auth.token, auth.record);
}

export async function listPasskeys(): Promise<PasskeyItem[]> {
  const res = await apiFetch<{ items: PasskeyItem[] }>("/api/cortex/passkey/list");
  return res.items;
}

function defaultDeviceLabel() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "Android phone";
  if (/iPhone|iPad/i.test(ua)) return "iPhone / iPad";
  if (/Linux/i.test(ua)) return "Linux device";
  if (/Mac/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows device";
  return "This device";
}

export async function registerPasskey(label = defaultDeviceLabel()): Promise<PasskeyItem> {
  const opts = await apiFetch<RegisterOptionsResponse>("/api/cortex/passkey/register/options", {
    method: "POST",
  });
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rp: opts.rp,
      user: {
        id: fromBase64Url(opts.user.id),
        name: opts.user.name,
        displayName: opts.user.displayName,
      },
      pubKeyCredParams: opts.pubKeyCredParams,
      timeout: opts.timeout,
      attestation: opts.attestation,
      authenticatorSelection: opts.authenticatorSelection,
      excludeCredentials: opts.excludeCredentials.map((c) => ({
        type: "public-key",
        id: fromBase64Url(c.id),
      })),
    },
  })) as PublicKeyCredential | null;

  if (!credential) throw new Error("Fingerprint setup cancelled.");
  const response = credential.response as AuthenticatorAttestationResponse;
  return apiFetch<PasskeyItem>("/api/cortex/passkey/register/verify", {
    method: "POST",
    body: {
      challenge: opts.challenge,
      id: credential.id,
      rawId: toBase64Url(credential.rawId),
      clientDataJSON: toBase64Url(response.clientDataJSON),
      attestationObject: toBase64Url(response.attestationObject),
      label,
    },
  });
}

export async function deletePasskey(id: string): Promise<void> {
  await apiFetch(`/api/cortex/passkey/${encodeURIComponent(id)}`, { method: "DELETE" });
}
