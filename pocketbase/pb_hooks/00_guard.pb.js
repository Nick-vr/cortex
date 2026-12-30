// Android remains on its original server. CORTEX never accepts shared keys.
routerUse((e) => {
  const path = e.request.url.path
  if (e.request.method === "OPTIONS" || !path.startsWith("/api/")) return e.next()
  if (path === "/api/health" || path.startsWith("/api/collections/_superusers/") || e.hasSuperuserAuth()) {
    return e.next()
  }
  if (/^\/api\/collections\/cortex_accounts\/auth-(with-password|refresh|methods)$/.test(path)) {
    return e.next()
  }
  if (/^\/api\/cortex\/passkey\/(status|login\/options|login\/verify)$/.test(path)) {
    return e.next()
  }
  if (e.auth && e.auth.collection().name === "cortex_accounts" && e.auth.getBool("owner")) {
    return e.next()
  }
  throw new UnauthorizedError("Sign in to CORTEX")
})
routerAdd("GET", "/api/cortex/ping", (e) => e.json(200, { ok: true }))
