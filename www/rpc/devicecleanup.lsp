<?lsp
if not request:issecure() then return response:senderror(403) end
if request:method()~="POST" then response:setheader("Allow","POST") return response:senderror(405) end
local zname=app.host(request)
local zkey=app.rcZonesT()[zname]
if not zkey or not app.authorized(request,zkey,"operator") or not app.checkCsrf(request) then return response:senderror(403) end
response:setheader("Cache-Control","no-store")
local session=request:session()
local actor=session.name or "administrator"
local data=request:data()
local log=app.clientLogger(request)
local sensitive=app.sensitive
if data.action=="preview" then
   local mode=data.mode or "archive"
   local days=tonumber(data.days)
   if not sensitive.validCleanupMode(mode) or not days or days%1~=0 or days<1 or days>36500 then
      return response:senderror(400)
   end
   local cutoff=os.time()-days*86400
   local devices,public,archived={},{},0
   for _,d in ipairs(app.db.inactive(zkey,cutoff,mode)) do
      if mode=="archive" and tonumber(d.archived)==1 then
         archived=archived+1
      else
         devices[#devices+1]={dkey=d.dkey,atime=d.atime,archived=d.archived}
         public[#public+1]={name=d.name,ip=d.ip,last=tonumber(d.atime),archived=tonumber(d.archived)==1}
      end
   end
   local id=sensitive.createCleanupPreview(session,zkey,cutoff,mode,devices)
   log(false,"Previewed %d inactive device%s for zone %s by %s",#devices,#devices==1 and "" or "s",zname,actor)
   return response:json({previewId=id,devices=public,archived=archived})
elseif data.action=="apply" then
   local cutoff,devices=sensitive.consumeCleanupPreview(session,zkey,data)
   if not cutoff then return response:senderror(409) end
   local mode=data.mode
   local done=app.deferred(response)
   app.changeDevices(zname,zkey,devices,mode,cutoff,function(ok,count)
      if not ok then
         log(true,"Inactive-device cleanup failed for zone %s by %s",zname,actor)
         return done(500,{error="Cleanup failed."})
      end
      log(false,mode=="archive" and "Archived %d inactive device%s in zone %s by %s" or
          "Removed %d inactive device%s from zone %s by %s",count,count==1 and "" or "s",zname,actor)
      done(200,{changed=count,skipped=#devices-count})
   end,log)
   return
end
return response:senderror(400)
?>
