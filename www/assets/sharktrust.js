(function () {
  "use strict";
  let sequence = 0;
  let activeButton;
  let activeDetails;
  const csrf = document.querySelector('meta[name="csrf-token"]').content;
  function collapse() {
    if (activeButton) {
      activeButton.setAttribute("aria-expanded", "false");
      activeButton.querySelector("span").className = "arrow darrow";
    }
    if (activeDetails) activeDetails.remove();
    activeButton = activeDetails = null;
  }
  document.querySelectorAll(".devtab .info").forEach(function (button) {
    button.addEventListener("click", async function () {
      const ticket = ++sequence;
      const same = button === activeButton;
      collapse();
      if (same) return;
      activeButton = button;
      const row = button.closest("tr");
      const name = row.querySelector(".name").textContent;
      try {
        const response = await fetch("/rpc/details.lsp?name=" + encodeURIComponent(name));
        if (!response.ok) throw new Error("Unable to load device details.");
        const data = await response.json();
        if (ticket !== sequence) return;
        const details = document.createElement("tr");
        details.className = "device-details";
        const cell = document.createElement("td");
        cell.colSpan = 3;
        const table = document.createElement("table");
        table.className = "table";
        [
          ["Last access", new Date(data.atime * 1000).toLocaleString()],
          ["Certificate expires", data.exptime ? new Date(data.exptime * 1000).toLocaleString() : "Not issued"],
          ["Details", data.info || "Not provided"]
        ].forEach(function (values) {
          const entry = table.insertRow();
          values.forEach(function (value) { entry.insertCell().textContent = value; });
        });
        cell.appendChild(table);
        if (data.canrem) {
          async function change(action) {
            const archive = action === "archive";
            const message = archive ?
              "Archive " + name + " until reconnect? Its name stays reserved. DNS and certificate renewal resume on authenticated check-in." :
              "Permanently delete " + name + " and its stored certificate? The device will need fresh enrollment.";
            if (!window.confirm(message)) return;
            const buttons = cell.querySelectorAll("button");
            buttons.forEach(b => b.disabled = true);
            try {
              const result = await fetch("/rpc/deletedevice.lsp", {
                method: "POST", body: new URLSearchParams({ name, csrf, action })
              });
              if (!result.ok || !(await result.json()).ok) throw new Error("Unable to update device.");
              location.reload();
            } catch (error) {
              portalToast.error(error.message);
              buttons.forEach(b => b.disabled = false);
            }
          }
          function addAction(label, action, style) {
            const button = document.createElement("button");
            button.className = "btn " + style;
            button.type = "button";
            button.textContent = label;
            button.addEventListener("click", () => change(action));
            cell.appendChild(button);
          }
          if (!data.archived) addAction("Archive until reconnect", "archive", "btn-primary");
          addAction("Delete permanently", "delete", "btn-danger");
        }
        details.appendChild(cell);
        row.after(details);
        activeDetails = details;
        button.setAttribute("aria-expanded", "true");
        button.querySelector("span").className = "arrow uarrow";
      } catch (error) { if (ticket === sequence) { collapse(); portalToast.error(error.message); } }
    });
  });
  document.querySelectorAll('input[name="password2"]').forEach(function (confirm) {
    const password = confirm.form.querySelector('input[name="password"]');
    function validate() { confirm.setCustomValidity(confirm.value === password.value ? "" : "Passwords must match."); }
    confirm.addEventListener("input", validate);
    password.addEventListener("input", validate);
  });
}());
