const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { AppUpdater, updateMode, isNewer } = require("../src/updater");

test("only packaged, installable targets use the native updater", () => {
  assert.equal(updateMode(false, "darwin", true), "off");
  assert.equal(updateMode(false, "win32"), "off");
  assert.equal(updateMode(true, "darwin", false), "notify");
  assert.equal(updateMode(true, "darwin", true), "install");
  assert.equal(updateMode(true, "linux"), "off");
  assert.equal(updateMode(true, "linux", false, "/home/user/Speaker.AppImage"), "install");
  assert.equal(updateMode(true, "win32"), "install");
  assert.ok(isNewer("v0.10.0", "0.9.1"));
  assert.ok(!isNewer("v0.4.0", "0.5.0"));
});

function fixture() {
  const native = new EventEmitter();
  const updater = new AppUpdater({ mode: "install", native });
  return { native, updater };
}

test("download once and wait for explicit restart even if checks overlap", async () => {
  const { native, updater } = fixture();
  const calls = [];
  native.quitAndInstall = (...args) => calls.push(args);
  let checks = 0;
  native.checkForUpdates = async () => {
    checks++;
    native.emit("checking-for-update");
    native.emit("update-available", { version: "0.6.0" });
    native.emit("download-progress", { percent: 55.3 });
  };
  assert.equal(native.autoInstallOnAppQuit, false);
  assert.equal(native.autoDownload, true);
  assert.equal(native.allowDowngrade, false);
  await Promise.all([updater.check(), updater.check()]);
  assert.equal(updater.state().percent, 55);
  updater.install();
  native.emit("update-downloaded", { version: "0.6.0" });
  await updater.check();
  assert.equal(checks, 1);
  assert.equal(updater.state().status, "ready");
  assert.deepEqual(calls, []);
  updater.install();
  updater.install();
  assert.deepEqual(calls, [[true, true]]);
});

test("a failed download can be retried", async () => {
  const { native, updater } = fixture();
  native.checkForUpdates = async () => ({ downloadPromise: Promise.reject(new Error("offline")) });
  await updater.check();
  assert.equal(updater.state().status, "error");
  native.checkForUpdates = async () => { native.emit("update-not-available"); };
  await updater.check();
  assert.equal(updater.state().status, "current");
  assert.equal(updater.state().error, "");
});

test("the sidebar retains readable notes for the downloaded version", () => {
  const { native, updater } = fixture();
  native.emit("update-available", { version: "0.6.0", releaseNotes: [
    { version: "0.6.0", note: "## What’s new\n- **Local radio**\n- [New controls](https://example.com)" },
    { version: "0.5.0", note: "Old changes" },
  ] });
  native.emit("update-downloaded", { version: "0.6.0" });
  assert.deepEqual(updater.state().releaseNotes, ["Local radio", "New controls"]);
  native.emit("update-downloaded", { version: "0.7.0" });
  assert.deepEqual(updater.state().releaseNotes, []);
  native.emit("update-downloaded", { version: "0.8.0", releaseNotes: "<ul><li>Music &amp; radio</li><li>New logo</li></ul>" });
  assert.deepEqual(updater.state().releaseNotes, ["Music & radio", "New logo"]);
});
