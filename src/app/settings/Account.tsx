import { useIsMutating } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Fingerprint, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  deletePasskey,
  getPasskeyStatus,
  listPasskeys,
  loginWithPasskey,
  type PasskeyItem,
  registerPasskey,
  supportsPasskeys,
} from "@/core/auth/passkey";
import { flush } from "@/core/offline/restore";
import { backendId, connected, pb } from "@/core/pocketbase/client";
import { Button } from "@/shared/ui/button";
import { Wordmark } from "../Wordmark";
import "@fontsource/anton/latin-400.css";
import "./settings.css";

export function Account() {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [passkeyReady, setPasskeyReady] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const count = useIsMutating();
  const signedIn = connected && pb.authStore.isValid;
  const canPasskey = supportsPasskeys();

  useEffect(() => {
    if (!connected) return;
    let active = true;
    if (signedIn) {
      void listPasskeys()
        .then((items) => {
          if (active) setPasskeys(items);
        })
        .catch(() => {});
    } else if (canPasskey) {
      void getPasskeyStatus().then((available) => {
        if (active) setPasskeyReady(available);
      });
    }
    return () => {
      active = false;
    };
  }, [signedIn, canPasskey]);

  async function handlePasskeyLogin() {
    setError("");
    setBusy(true);
    try {
      await loginWithPasskey();
      location.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(msg || "Fingerprint sign-in failed. Try again or use your password.");
      setBusy(false);
    }
  }

  async function handleAddPasskey() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const added = await registerPasskey();
      setPasskeys((prev) => [added, ...prev]);
      setNotice("Fingerprint added for this device.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(msg || "Could not add fingerprint on this device.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemovePasskey(item: PasskeyItem) {
    if (!confirm(`Remove fingerprint "${item.label}"?`)) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await deletePasskey(item.id);
      setPasskeys((prev) => prev.filter((k) => k.id !== item.id));
    } catch {
      setError("Could not remove fingerprint.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account">
      <Link to="/" aria-label="Back to CORTEX">
        <ArrowLeft size={20} /> <Wordmark />
      </Link>
      {connected && import.meta.env.DEV && (
        <p>
          Connected to production ({backendId}) via Vite /api proxy · Read-only in Vite. Changes to
          this backend affect your real records.
        </p>
      )}
      {!connected ? (
        <>
          <h1>Disconnected</h1>
          <p>
            Set VITE_CORTEX_ORIGIN in .env.local to the verified private HTTPS address and restart
            Vite to access your data.
          </p>
        </>
      ) : pb.authStore.isValid ? (
        <>
          <h1>Settings</h1>
          <p>{pb.authStore.record?.email}</p>
          <p>
            {count ? `${count} pending changes will be kept on this device.` : "No pending changes"}
          </p>
          {canPasskey && (
            <section className="passkeys">
              <h2>Fingerprint</h2>
              {passkeys.length > 0 ? (
                <ul>
                  {passkeys.map((item) => (
                    <li key={item.id}>
                      <span>
                        <Fingerprint size={16} />
                        {item.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.label}`}
                        disabled={busy || import.meta.env.DEV}
                        onClick={() => void handleRemovePasskey(item)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No fingerprint enrolled yet. Add this device for one-tap unlock.</p>
              )}
              <Button
                type="button"
                disabled={busy || import.meta.env.DEV}
                onClick={() => void handleAddPasskey()}
              >
                <Fingerprint size={18} />
                Add fingerprint
              </Button>
            </section>
          )}
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          <Button
            onClick={async () => {
              try {
                await flush();
                pb.authStore.clear();
              } catch {
                window.dispatchEvent(new Event("cortex:storage"));
              }
            }}
          >
            Sign out
          </Button>
        </>
      ) : (
        <>
          <h1>Sign in</h1>
          {passkeyReady && (
            <Button type="button" disabled={busy} onClick={() => void handlePasskeyLogin()}>
              <Fingerprint size={18} />
              {busy ? "Verifying…" : "Unlock with fingerprint"}
            </Button>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              const data = new FormData(e.currentTarget);
              setBusy(true);
              try {
                await pb
                  .collection("cortex_accounts")
                  .authWithPassword(String(data.get("email")), String(data.get("password")));
                location.reload();
              } catch {
                setError("Could not sign in. Check your credentials and connection.");
                setBusy(false);
              }
            }}
          >
            <label>
              Email
              <input type="email" name="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <input type="password" autoComplete="current-password" name="password" required />
            </label>
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </>
      )}
    </main>
  );
}
