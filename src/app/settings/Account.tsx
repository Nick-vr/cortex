import { useIsMutating } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { flush } from "@/core/offline/restore";
import { backendId, connected, pb } from "@/core/pocketbase/client";
import { Button } from "@/shared/ui/button";
import "./settings.css";
export function Account() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const count = useIsMutating();
  return (
    <main className="account">
      <Link to="/">
        <ArrowLeft size={18} /> CORTEX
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
          <Button
            onClick={async () => {
              await flush();
              pb.authStore.clear();
              location.reload();
            }}
          >
            Sign out
          </Button>
        </>
      ) : (
        <>
          <h1>Sign in</h1>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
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
