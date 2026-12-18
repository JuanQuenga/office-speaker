// Run the built renderer in Electron with controlled directory responses and no audio.
const { app, BrowserWindow, ipcMain } = require("electron");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const station = { id: "1", name: "Local station", country: "Canada", tags: [], codec: "AAC" };
const stations = Array.from({ length: 30 }, (_, n) => ({ ...station, id: String(n), name: "Station " + n }));

async function run() {
  const win = new BrowserWindow({
    width: 980, height: 660, show: false,
    webPreferences: { preload: path.join(root, "src/preload.js"), backgroundThrottling: false },
  });
  const state = {
    status: "ready", platform: process.platform, settings: { name: "Office" },
    update: {}, remote: {}, airplay: {}, radio: { recent: [], favorites: [], location: "" },
  };
  ipcMain.handle("get-state", () => state);
  ipcMain.handle("radio-location", (_, value) => {
    if (value === "invalid") return { ok: false, error: "Location not found." };
    state.radio.location = value;
    state.radio.area = value ? "Detroit, Michigan" : "";
    win.webContents.send("state", state);
    return { ok: true };
  });
  let pending;
  ipcMain.handle("radio-browse", (_, query) => {
    if (query.local || query.q) return new Promise(resolve => { pending = resolve; });
    return { ok: true, stations };
  });
  await win.loadFile(path.join(root, "dist-renderer/index.html"));
  const js = source => win.webContents.executeJavaScript(source);
  const waitFor = async condition => {
    for (let i = 0; i < 150; i++) {
      if (await js(condition)) return;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw Error("Timed out waiting for " + condition);
  };
  await waitFor('document.querySelector("nav button") !== null');
  await js('document.querySelector("nav button:nth-child(2)").click()');
  const positions = () => js(`Array.from(document.querySelectorAll(".station-tabs button"), b => {
    const {x, y, width, height} = b.getBoundingClientRect();
    return [x, y, width, height];
  })`);
  const click = n => js(`document.querySelector(".station-tabs button:nth-child(${n})").click()`);
  const loaded = 'document.querySelectorAll(".station-row").length === 30';
  const waiting = 'document.querySelector(".radio-loading") !== null';
  const empty = 'document.querySelector(".empty-radio") !== null';
  for (const width of [980, 820]) {
    win.setContentSize(width, 560);
    await waitFor(loaded);
    await waitFor('window.innerWidth === ' + width);
    const start = await positions();
    assert.equal(start.length, 3);
    await js('document.querySelector(".radio-results").scrollTop = 500');
    assert.deepEqual(await positions(), start);
    await click(2);
    await waitFor(waiting);
    assert.deepEqual(await positions(), start);
    await waitForPending();
    await click(3);
    await waitFor(empty);
    pending({ ok: true, stations: [station] });
    pending = null;
    await js("new Promise(resolve => setTimeout(resolve, 80))");
    assert.equal(await js(empty), true);
    assert.deepEqual(await positions(), start);
    await click(2);
    await waitForPending();
    pending({ ok: true, stations: [{ ...station, distanceKm: 3.2 }], area: "Toronto" });
    pending = null;
    await waitFor('document.querySelector(".local-location")?.textContent.includes("Toronto")');
    await waitFor('document.querySelector(".station-row")?.textContent.includes("3.2 km")');
    await js('document.querySelector(".local-location button").click()');
    await waitFor('document.querySelector(".local-location input") !== null');
    const enterLocation = async value => {
      await js(`{
        const input = document.querySelector(".local-location input");
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }`);
      await waitFor('document.querySelector(".local-location button[type=submit]")?.disabled === false');
      await js('document.querySelector(".local-location button[type=submit]").click()');
    };
    await enterLocation("invalid");
    await waitFor('document.querySelector(".local-location [role=alert]")?.textContent === "Location not found."');
    await enterLocation("48201");
    await waitForPending();
    await waitFor('document.querySelector(".local-location")?.textContent.includes("Detroit, Michigan")');
    await waitFor('document.querySelector(".local-location")?.textContent.includes("48201")');
    assert.equal(await js('document.querySelector(".local-location input")'), null);
    pending({ ok: true, stations: [], area: "Detroit, Michigan" });
    pending = null;
    await waitFor(empty);
    await js('document.querySelector(".local-location button").click()');
    await waitFor('document.querySelector(".local-location input")?.value === "48201"');
    await js('Array.from(document.querySelectorAll(".local-location button")).find(b => b.textContent === "Use automatic location").click()');
    await waitForPending();
    pending({ ok: true, stations: [{ ...station, distanceKm: 3.2 }], area: "Toronto" });
    pending = null;
    await waitFor('document.querySelector(".local-location")?.textContent.includes("Toronto")');
    assert.equal(await js('document.querySelector(".local-location").textContent.includes("Automatic")'), true);
    assert.deepEqual(await positions(), start);
    await click(1);
    await waitFor(loaded);
    assert.deepEqual(await positions(), start);
    await js(`{
      const input = document.querySelector('input[type=search]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Jazz');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }`);
    await waitForPending();
    await click(3);
    await waitFor(empty);
    pending({ ok: true, stations: [station] });
    pending = null;
    await click(2);
    await waitForPending();
    pending({ ok: false, error: "Offline", stations: [] });
    pending = null;
    await waitFor('document.querySelector(".empty-radio p")?.textContent === "Offline"');
    assert.deepEqual(await positions(), start);
    await click(1);
    await waitFor(loaded);
    console.log("Stable Radio navigation at", width);
  }
  // An update can arrive while browsing. Keep the user on the same station list.
  let installs = 0;
  ipcMain.handle("app-update-install", () => { installs++; });
  const pushUpdate = status => {
    state.update = { status, version: "0.6.0", percent: 50, releaseNotes: ["New local stations"] };
    win.webContents.send("state", state);
  };
  const button = 'document.querySelector(".sidebar-update button")';
  const tooltip = 'document.querySelector("#release-summary")';
  const visible = tooltip + '.checkVisibility({visibilityProperty:true})';
  pushUpdate("downloading");
  await waitFor(button + '?.textContent.includes("50%")');
  await js(button + '.click()');
  pushUpdate("ready");
  await waitFor(button + '?.textContent.includes("Restart to update")');
  assert.equal(installs, 0);
  await js(button + '.focus()');
  await waitFor(visible);
  assert.match(await js(tooltip + '.innerText'), /New local stations/);
  await js(button + '.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true}))');
  await waitFor('!' + visible);
  await js(button + '.click()');
  await js("window.speaker.getState()");
  assert.equal(installs, 1);
  assert.ok(await js(loaded));
  pushUpdate("available");
  await waitFor(button + '?.textContent.includes("Download update")');
  pushUpdate("current");
  await waitFor(button + ' === null');
  console.log("Sidebar update action and release notes passed");

  const commands = [];
  ipcMain.handle("command", (_, name) => { commands.push(name); });
  Object.assign(state, { status: "connected", source: "spotify", soloist: { failedTrack: "Chosen song" } });
  win.webContents.send("state", state);
  await js('document.querySelector("nav button").click()');
  await waitFor('document.querySelector("[role=status]")?.textContent.includes("Chosen song")');
  assert.deepEqual(commands, []);
  await js('document.querySelector("[role=status] button").click()');
  await js("window.speaker.getState()");
  assert.deepEqual(commands, ["retry"]);
  console.log("Spotify retry action passed");

  async function waitForPending() {
    for (let i = 0; i < 100 && !pending; i++) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(pending, "Local request was started");
  }
}
app.whenReady().then(run).then(() => app.exit(0), error => { console.error(error); app.exit(1); });
