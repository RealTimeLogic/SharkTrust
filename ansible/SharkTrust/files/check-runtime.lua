-- Interpreter-only check: no listeners, portal startup, DNS changes or ACME orders.
local ok,err=pcall(function()
   assert(type(ba.parsecerttime)=="function","Mako certificate APIs are required")
   assert(type(ba.crypto.PBKDF2)=="function","Mako PBKDF2 is required")
   local engine=assert(require"acme/engine".create())
   assert(type(engine.renewalInfo)=="function","ACME ARI resources are required")
   assert(type(luasql.sqlite)=="function","SQLite support is required")
   -- Exercise the same binary certificate export used by the Minnow client.
   local key=assert(ba.create.key{key="ecc",curve="SECP384R1"})
   local csr=assert(ba.create.csr(key,{commonname="SharkTrust runtime check"},"",{"SSL_CA"},{"KEY_CERT_SIGN"}))
   local now=os.time()
   local pem=assert(ba.create.certificate(csr,key,os.date("!*t",now-60),os.date("!*t",now+3600),
      1,{profile="rootCA",pathLen=0}))
   local cert=assert(ba.create.sharkcert(pem,key))
   assert(type(cert.data)=="function","SharkTrust requires Mako built with BA_ENABLE_TLS_TOOLS=1")
   assert(#cert:data()>0,"SharkTrust binary certificate export failed")
end)
if not ok then print(err) end
mako.exit(ok and 0 or 1)
