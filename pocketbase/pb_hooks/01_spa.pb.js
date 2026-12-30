// Service runs with --indexFallback=false. Keep /api, /_ and static files
// under PocketBase control, including missing paths and non-HTML requests.
routerUse((e) => {
  const path = e.request.url.path
  if (e.request.method === "GET" && path !== "/" &&
      !/^\/(api|_|assets)(\/|$)/.test(path) && !path.includes(".") &&
      e.request.header.get("Accept").includes("text/html")) {
    return e.fileFS($os.dirFS("/opt/cortex-pocketbase/current/pb_public"), "index.html")
  }
  return e.next()
})
