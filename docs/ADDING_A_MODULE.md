# Adding a module

1. Create src/modules/<id> and implement its own domain, pages, layout, navigation, error UI and tests. Put reusable infrastructure in core only if multiple features need it.
2. Expose pages and layout from index.ts. Keep manifest.ts independent of the page tree. Use ModuleManifest with a unique id, name, literal base path, accent, order, enabled flag, and poster URL. Import a square WebP from the module’s assets directory. Keep the main subject near the center with room for angled cropping and the lower caption.
3. Prefix queries, mutations and browser storage with the module ID. Provide a lazy register function for mutation defaults that can run before hydration without mounting UI. Use stable IDs and idempotent handlers. Keep old handlers available while writes might still be queued.
4. Compose the public pages under src/routes/<id>. Wrap the layout in Private. Provide pending and error components. Let Vite regenerate the route tree.
5. Register the manifest in src/app/module-registry.ts. Check the launcher at phone widths before enabling more slots.
6. If needed, add a timestamped migration with private rules and domain-prefixed names. Keep shared auth in core. Use the same Pi, root package, PWA and release. Back up before any approved migration.

Add browser fixtures and test deep links, offline replay from the launcher and module isolation. Run all README checks.
