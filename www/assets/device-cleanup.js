// Require an explicit choice in the page. Escape and Cancel never submit an action.
function deviceActionDialog(title, message, action) {
  const dialog = document.createElement("dialog");
  dialog.className = "device-confirm";
  dialog.setAttribute("aria-labelledby", "device-confirm-title");
  dialog.setAttribute("aria-describedby", "device-confirm-message");
  dialog.innerHTML = `
    <h2 id="device-confirm-title"></h2>
    <p id="device-confirm-message"></p>
    <form method="dialog">
      <button class="btn device-cancel" value="cancel" autofocus>Cancel</button>
    </form>`;
  dialog.querySelector("h2").textContent = title;
  dialog.querySelector("p").textContent = message;
  if (action === "archive" || action === "delete") {
    const confirm = document.createElement("button");
    confirm.value = "confirm";
    confirm.className = action === "archive" ? "btn btn-primary" : "btn btn-danger";
    confirm.textContent = action === "archive" ? "Archive until reconnect" : "Delete permanently";
    dialog.querySelector("form").append(confirm);
  } else {
    dialog.querySelector("button").textContent = "Close";
  }
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    }, {once: true});
    dialog.showModal();
  });
}

// Each portal supplies its own authenticated transport and inactivity threshold.
function deviceCleanup(root, options) {
  "use strict";
  const byDate = Boolean(options.before);
  root.classList.add("device-cleanup");
  root.innerHTML = `
    <form autocomplete="off">
      <fieldset>
        <legend>What should happen to inactive devices?</legend>
        <div class="cleanup-modes">
          <label>
            <input type="radio" name="mode" value="archive" checked>
            <span><strong>Archive until reconnect</strong>
            <small>Keep names reserved. Devices return automatically on authenticated check-in.</small></span>
          </label>
          <label>
            <input type="radio" name="mode" value="delete">
            <span><strong>Delete permanently</strong>
            <small>Free the names and remove registrations. Devices must enroll again.</small></span>
          </label>
        </div>
        <div class="cleanup-delete" hidden>
          <div class="cleanup-danger" role="alert">
            <strong>Permanent deletion cannot be undone.</strong>
            Saved device credentials will stop working. Issued certificates are not revoked.
          </div>
          <label class="cleanup-scope">
            <input type="checkbox" name="archivedOnly">
            <span><strong>Only archived devices</strong>
            <small>Use the last contact time, even if the device was archived more recently.</small></span>
          </label>
        </div>
        <div class="cleanup-filter">
          <label><span></span><input class="form-control" name="threshold" required></label>
          <button type="submit" class="btn btn-primary">Preview inactive devices</button>
        </div>
        <small class="cleanup-hint"></small>
      </fieldset>
    </form>
    <div class="cleanup-status" role="status"></div>
    <div class="cleanup-results"></div>`;
  const find = selector => root.querySelector(selector);
  const form = find("form"), fields = find("fieldset"), threshold = form.elements.threshold;
  const deletion = find(".cleanup-delete"), archivedOnly = form.elements.archivedOnly;
  const previewButton = find(".cleanup-filter button");
  const result = find(".cleanup-results"), status = find(".cleanup-status");
  find(".cleanup-filter span").textContent = byDate ? "Last contact before (UTC)" : "Days inactive";
  threshold.type = byDate ? "date" : "number";
  if (!byDate) threshold.min = "1";
  threshold.max = options.max;
  threshold.value = options.before || "90";
  find(".cleanup-hint").textContent = options.hint + " Review the list before confirming.";
  function reset() {
    result.replaceChildren();
    status.textContent = "";
    status.classList.remove("cleanup-error");
    deletion.hidden = form.elements.mode.value !== "delete";
    if (deletion.hidden) archivedOnly.checked = false;
    previewButton.textContent = archivedOnly.checked ? "Preview archived devices" : "Preview inactive devices";
  }
  form.addEventListener("input", reset);
  function fail(error) {
    result.replaceChildren();
    status.textContent = error.message;
    status.classList.add("cleanup-error");
  }
  function count(n) { return n + (n === 1 ? " device" : " devices"); }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (fields.disabled) return;
    reset();
    const mode = archivedOnly.checked ? "deleteArchived" : form.elements.mode.value;
    fields.disabled = true;
    status.textContent = "Checking last contact times…";
    try {
      const response = await options.preview(mode, threshold.value);
      const devices = Array.isArray(response.devices) ? response.devices : [];
      const notes = [];
      if (!devices.length) notes.push(mode === "deleteArchived" ?
        "No archived devices match this cutoff." : "No devices match this action and cutoff.");
      if (response.archived) notes.push("Skipped " + count(response.archived) +
        (response.archived === 1 ? " that was already archived." : " that were already archived."));
      if (response.legacy) notes.push("Skipped " + response.legacy +
        (response.legacy === 1 ? " legacy device" : " legacy devices") + " without individual credentials.");
      status.textContent = notes.join(" ");
      if (devices.length) {
        review(response, devices, mode);
        if (!status.textContent) result.scrollIntoView({block: "nearest"});
        else status.scrollIntoView({block: "nearest"});
      }
    } catch (error) { fail(error); }
    finally { fields.disabled = false; }
  });
  function review(preview, devices, mode) {
    const permanent = mode !== "archive";
    result.innerHTML = `
      <div class="cleanup-summary"><strong aria-live="polite"></strong>
        <small>Preview valid for 5 minutes. Devices that reconnect are skipped.</small></div>
      <div class="cleanup-scroll"><table>
        <thead><tr><th><input type="checkbox" aria-label="Select all devices" checked></th>
          <th>Device</th><th>IP address</th><th>Last contact</th></tr></thead>
        <tbody></tbody>
      </table></div>
      <div class="cleanup-confirm">
        <label><input type="checkbox"><span></span></label>
        <button type="button" class="btn" disabled></button>
      </div>`;
    const body = find("tbody"), all = find("thead input");
    const ack = find(".cleanup-confirm input"), apply = find(".cleanup-confirm button");
    const summary = find(".cleanup-summary strong");
    apply.classList.add(permanent ? "btn-danger" : "btn-primary");
    find(".cleanup-confirm span").textContent = permanent ?
      "I understand that deleting these registrations is permanent and disables their saved credentials." :
      "Archive the selected devices until they reconnect.";
    if (permanent) find(".cleanup-confirm").classList.add("cleanup-danger");
    const checks = devices.map(device => {
      const row = body.insertRow();
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = true;
      box.setAttribute("aria-label", "Select " + device.name + " " + device.ip);
      row.insertCell().append(box);
      const name = row.insertCell();
      name.textContent = device.name;
      if (mode !== "deleteArchived" && (device.archived || device.legacy)) {
        const badge = document.createElement("span");
        badge.className = "device-badge";
        badge.textContent = device.archived ? "Archived" : "Legacy";
        name.append(badge);
      }
      row.insertCell().textContent = device.ip;
      const last = typeof device.last === "number" ? device.last * 1000 : device.last;
      row.insertCell().textContent = new Date(last).toLocaleString();
      return box;
    });
    function update() {
      const n = checks.filter(box => box.checked).length;
      all.indeterminate = n > 0 && n < checks.length;
      all.checked = n === checks.length;
      summary.textContent = n + " of " + count(checks.length) +
        (mode === "deleteArchived" ? " selected from the archive" : " selected");
      apply.textContent = permanent ? "Delete " + count(n) + " permanently" : "Archive " + count(n);
      ack.checked = false;
      apply.disabled = true;
      ack.disabled = !n;
    }
    update();
    body.addEventListener("change", update);
    all.addEventListener("change", () => { checks.forEach(box => box.checked = all.checked); update(); });
    ack.addEventListener("change", () => { apply.disabled = !ack.checked; });
    apply.addEventListener("click", async () => {
      if (fields.disabled || !ack.checked) return;
      const selected = checks.map(box => box.checked ? "1" : "0").join("");
      fields.disabled = true;
      result.querySelectorAll("input,button").forEach(control => control.disabled = true);
      try {
        const saved = await options.apply(preview, {mode, selected, acknowledge: mode});
        form.elements.mode.value = "archive";
        reset();
        status.textContent = count(saved.changed) + (permanent ? " permanently deleted." : " archived until reconnect.") +
          (saved.skipped ? " Skipped " + count(saved.skipped) + " that changed after preview." : "") +
          (saved.warning ? " " + saved.warning : "");
        status.scrollIntoView({block: "nearest"});
      } catch (error) { fail(error); }
      finally { fields.disabled = false; }
    });
  }
}

(() => {
  const root = document.getElementById("device-cleanup");
  if (!root) return;
  const {endpoint, csrf, before, max} = root.dataset;
  async function send(fields) {
    const response = await fetch(endpoint, {
      method: "POST", headers: {"X-Requested-With": "XMLHttpRequest"},
      body: new URLSearchParams({csrf, ...fields})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Error(data?.error || (response.status === 409 ?
      "This preview is no longer valid. Preview the devices again." : "Request failed. Reload the page and try again."));
    return data;
  }
  deviceCleanup(root, {
    before, max: max || "36500",
    hint: before ? "Active reverse connections are excluded." : "Only devices in this zone are included.",
    preview: (mode, value) => send({action: "preview", mode, [before ? "date" : "days"]: value}),
    apply: (preview, fields) => send({action: "apply", previewId: preview.previewId, ...fields})
  });
})();
