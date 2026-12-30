# WatchDeck to FRAME

The baseline is Nick-vr/watchDeck master at ab0d607d1aa9df00cd90adb526c772187640d038. The Android app uses hash routing, Capacitor and a saved shared key. Its server guards open rules using X-WatchDeck-Key. Its documented binary is 0.39.11. The running WatchDeck server was not inspected or changed.

CORTEX uses a separate production installation with a regular owner account and private collection rules. No shared-key bridge is installed. Existing Android clients continue talking to their original server. Keep that installation independent.

## Authorized transition

1. On Android connect to Tailscale and open WatchDeck. Wait for the offline indicator to disappear and the pending count to reach zero. Verify recent episode progress and the last viewing. Do not uninstall, reset storage or clear the queue. Android WebView storage cannot be read by the PWA.
2. Stop entering new changes during the handoff. Export WatchDeck's version 1 JSON through its settings and keep a protected original. Run `node scripts/verify-export.mjs /private/source.json` offline to record counts and any unmatched watch references. History can legitimately outlive a removed library title.
3. Confirm the approved CORTEX installation has a working owner login. Back up CORTEX first. Use an empty personal library for the initial transfer. After explicit import approval, use FRAME → Me → Settings → Import backup. The transaction merges media by type and TMDB ID, episodes by show, season and number, movie watches by source record ID, and the settings singleton. It does not import server credentials or the TMDB cache.
4. Export FRAME and compare with `node scripts/verify-export.mjs /private/source.json /private/frame.json`. Check media statuses, favourites, ratings, date and season boundaries, rewatches, provider preferences and Belgian availability. Counts and natural relationships must agree. Keep the source export protected.
5. Switch daily use only after verification. The two apps do not synchronize with each other. On failure, return to WatchDeck unchanged, preserve CORTEX writes and exports, and follow [rollback](BACKUP_RESTORE.md) if needed. Never automatically copy changes back to WatchDeck.
