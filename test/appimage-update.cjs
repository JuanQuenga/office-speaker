// Run with Electron after dist:linux. Download the built AppImage without installing it.
const { app } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const { AppUpdater } = require("../src/updater");

async function run() {
  assert.equal(process.platform, "linux");
  const dir = path.resolve(__dirname, "../dist");
  const manifest = fs.readFileSync(path.join(dir, "latest-linux.yml"), "utf8");
  const file = manifest.match(/^path: (.+)$/m)[1];
  assert.equal(path.basename(file), file);
  assert.ok(fs.existsSync(path.join(dir, file)));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "office-speaker-ota-"));
  process.env.XDG_CACHE_HOME = temp;
  process.env.APPIMAGE = path.join(temp, "old.AppImage");
  app.setPath("userData", temp);
  app.setVersion("0.0.1");
  Object.defineProperty(app, "isPackaged", { value: true });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/latest-linux.yml") return res.end(manifest);
    if (url.pathname !== "/" + file) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Length": fs.statSync(path.join(dir, file)).size });
    fs.createReadStream(path.join(dir, file)).pipe(res);
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    process.env.OFFICE_SPEAKER_UPDATE_URL = "http://127.0.0.1:" + server.address().port + "/";
    await app.whenReady();
    const { autoUpdater } = require("electron-updater");
    autoUpdater.updateConfigPath = path.join(dir, "linux-unpacked/resources/app-update.yml");
    autoUpdater.disableDifferentialDownload = true;
    const updater = new AppUpdater({ log: console.log });
    assert.equal(autoUpdater.autoInstallOnAppQuit, false);
    await updater.check();
    assert.equal(updater.state().status, "ready");
    assert.equal(updater.state().version, require("../package.json").version);
    assert.equal(updater.state().percent, 100);
    assert.ok(updater.state().releaseNotes.length > 0, "Release highlights reached the sidebar state");
    console.log("AppImage update verified without installing.");
  } finally {
    server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
run().then(() => app.exit(0), error => { console.error(error); app.exit(1); });
