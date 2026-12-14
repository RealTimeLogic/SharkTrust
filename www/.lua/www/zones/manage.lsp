<?lsp
local wanT = app.rwWanT(page.zkey)
_emit'<div class="device-toolbar"><h2>Registered Devices</h2>'
if app.authorized(request,page.zkey,"operator") then _emit'<a href="/cleanup">Remove Inactive Devices</a>' end
_emit'</div>'
if not next(wanT) then _emit'<p>No devices to display.</p>' end
for wip, wanT in pairs(wanT) do
?>

<div class="card card-body">
<h2><?lsp=wip?></h2>
<div class="table-wrap"><table class="table device-list table-striped table-bordered">
  <thead class="table-heading"><tr><th>Name</th><th>IP address</th><th>Actions</th></tr></thead>
  <tbody class="devtab">
<?lsp
   for dname,ip in pairs(wanT) do
      _emit('<tr><td class="name">',dname,
                     '</td><td>',ip,
                     '</td><td><button type="button" class="info" aria-expanded="false">Details <span class="arrow darrow"></span></button></td></tr>')
   end
?>
  </tbody>
</table></div>
</div>
<?lsp end ?>

