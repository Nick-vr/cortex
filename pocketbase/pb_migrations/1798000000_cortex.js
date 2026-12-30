// Add the personal account and schedules without rebuilding any WatchDeck records.
migrate((app)=>{
  const accounts=new Collection({
    type:"auth",name:"cortex_accounts",
    fields:[{name:"owner",type:"bool",required:true}],
    indexes:["CREATE UNIQUE INDEX cortex_single_owner ON cortex_accounts (owner)"],
    passwordAuth:{enabled:true,identityFields:["email"]},
    listRule:null,viewRule:null,createRule:null,updateRule:null,deleteRule:null,
  })
  app.save(accounts)
  const rule='@request.auth.collectionName = "cortex_accounts" && @request.auth.owner = true'
  const permissions={listRule:rule,viewRule:rule,createRule:rule,updateRule:rule,deleteRule:rule}
  for (const name of ["media","episode_watches","movie_watches","settings"]) {
    const collection=app.findCollectionByNameOrId(name)
    for (const key of Object.keys(permissions)) {
      if (key==="deleteRule"&&name==="settings") continue
      collection[key]=rule
    }
    app.save(collection)
  }
  app.save(new Collection({
    name:"flux_expenses", type:"base", ...permissions,
    fields:[{type:"json",name:"versions",required:true,maxSize:1000000},
      {type:"json",name:"paidDates",maxSize:1000000},
      {type:"autodate",name:"created",onCreate:true},
      {type:"autodate",name:"updated",onCreate:true,onUpdate:true}]
  }))
},()=>{
  throw new Error("Restore the pre-migration snapshot with the matching CORTEX release. Never drop user data.")
})
