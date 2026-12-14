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
        const facts = document.createElement("div");
        facts.className = "device-facts";
        [
          ["Last contact", new Date(data.atime * 1000).toLocaleString()],
          ["Certificate expires", data.exptime ? new Date(data.exptime * 1000).toLocaleString() : "Not issued"],
          ["Details", data.info || "Not provided"]
        ].forEach(function (values) {
          const entry = document.createElement("div");
          entry.className = "device-field";
          const label = document.createElement("strong");
          label.textContent = values[0];
          entry.append(label, values[1]);
          facts.append(entry);
        });
        cell.append(facts);
        if (data.canrem) {
          const actions = document.createElement("div");
          actions.className = "device-actions";
          const note = document.createElement("small");
          note.textContent = data.archived ? "Archived until authenticated check-in." :
            "Archiving reserves the name. The device returns automatically on authenticated check-in.";
          actions.append(note);
          cell.append(actions);
          async function change(action) {
            const archive = action === "archive";
            const title = archive ? "Archive " + name + "?" : "Permanently delete " + name + "?";
            const message = archive ?
              "The name stays reserved. DNS and certificate renewal resume when the device checks in with its saved credential." :
              "This removes the registration and stored certificate. It cannot be undone. The device must enroll again.";
            if (!await deviceActionDialog(title, message, action)) return;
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
            actions.append(button);
          }
          if (!data.archived) addAction("Archive until reconnect", "archive", "btn-primary");
          addAction("Delete permanently", "delete", "device-delete");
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
