import PocketBase, { LocalAuthStore, type SendOptions } from "pocketbase";

const devOrigin = import.meta.env.DEV ? import.meta.env.VITE_CORTEX_ORIGIN : undefined;
export const connected =
  !import.meta.env.DEV ||
  (import.meta.env.MODE !== "test" &&
    typeof devOrigin === "string" &&
    /^https:\/\/nickpi\.[a-z0-9-]+\.ts\.net:8093$/.test(devOrigin));
export const backendId = import.meta.env.DEV
  ? connected
    ? devOrigin
    : "disconnected"
  : location.origin;
export const pb = new PocketBase(
  connected ? location.origin : "https://disconnected.invalid",
  new LocalAuthStore(`cortex:${backendId}:auth`),
);
pb.autoCancellation(false);
let sessionAccount: string | undefined;
export function bindSession(account: string) {
  sessionAccount = account;
}
export function ownsSession() {
  return !sessionAccount || pb.authStore.record?.id === sessionAccount;
}
pb.beforeSend = (url, options) => {
  if (!ownsSession())
    throw Object.assign(Error("The active CORTEX account changed."), { status: 401 });
  if (!connected) throw Error("No production origin configured");
  if (
    import.meta.env.DEV &&
    (options.method ?? "GET").toUpperCase() !== "GET" &&
    !/\/api\/collections\/cortex_accounts\/auth-(with-password|refresh)$/.test(
      new URL(url).pathname,
    )
  )
    throw Error("Development is read-only");
  return {
    url,
    options: { ...options, signal: options.signal ?? AbortSignal.timeout(20000) },
  };
};
export const getPb = () => pb;
export const isConfigured = () => connected && pb.authStore.isValid;
let failed = () => {};
export function setTransportFailureHandler(handler: () => void) {
  failed = handler;
}
export function notifyTransportFailure() {
  failed();
}
export async function apiFetch<T>(
  path: string,
  { timeoutMs = 20000, ...options }: SendOptions & { timeoutMs?: number } = {},
) {
  try {
    return await pb.send<T>(path, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if ((error as { status: number }).status === 0) failed();
    throw error;
  }
}
export async function pingServer() {
  try {
    const response = await apiFetch<{ ok: boolean }>("/api/cortex/ping", { timeoutMs: 6000 });
    return response.ok === true;
  } catch (error) {
    if (ownsSession() && [401, 403].includes((error as { status: number }).status))
      pb.authStore.clear();
    return false;
  }
}
