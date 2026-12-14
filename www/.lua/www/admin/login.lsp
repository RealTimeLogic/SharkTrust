<?lsp
 local ispost = request:method() == "POST"
 if ispost then
    local data=request:data()
    if app.checkAdminCredentials(data.ba_username, data.ba_password) then
       app.login(request,nil,data.ba_username)
       return response:sendredirect"manage"
    end
    ba.sleep(1000)
 end 
?>
<div class="card card-body">
  <?lsp= ispost and '<div class="alert alert-danger" role="alert">Incorrect username or password.</div>' or '' ?>
  <form method="post" id="login_form">
<input type="hidden" name="csrf" value="<?lsp=page.csrf?>">
    <div class="form-group">
      <label for="Username">Username</label>
      <input type="text" name="ba_username" class="form-control" id="Username" autocomplete="username" autofocus required>
    </div>
    <div class="form-group">
      <label for="Password">Password</label>
      <input type="password" name="ba_password" class="form-control" id="Password" autocomplete="current-password" required>
    </div>
    <input type="submit" class="btn btn-primary btn-block" value="Sign in">
  </form>
</div>
