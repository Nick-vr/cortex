import { useRegisterSW } from "virtual:pwa-register/react";
import { flush } from "../offline/restore";
export function Update() {
  const {
    needRefresh: [show, set],
    updateServiceWorker,
  } = useRegisterSW();
  return show ? (
    <aside className="update">
      Update available{" "}
      <button
        type="button"
        onClick={async () => {
          await flush();
          await updateServiceWorker(true);
        }}
      >
        Restart
      </button>
      <button type="button" onClick={() => set(false)}>
        Later
      </button>
    </aside>
  ) : null;
}
