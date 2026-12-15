// GitHub Releases delivers complete installers. Never restart a shared speaker
// or trigger a Windows elevation prompt without an explicit install request.
"use strict";

const { app, shell } = require("electron");
const { macOta } = require("../package.json");

function updateMode(packaged, platform, signedMac, appImage) {
  if (!packaged) return "off";
  if (platform === "win32" || (platform === "linux" && appImage)) return "install";
  if (platform === "darwin") return signedMac ? "install" : "notify";
  return "off";
}

const REPO = "JuanQuenga/office-speaker";
const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
const FIRST_CHECK_MS = 30 * 1000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

function isNewer(candidate, current) {
  const parse = (version) => version.replace(/^v/, "").split(/[.-]/).map((part) => Number(part) || 0);
  const a = parse(candidate);
  const b = parse(current);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

// The installer feed carries Markdown, GitHub may supply HTML or per-version notes.
function releaseHighlights(notes, version) {
  if (Array.isArray(notes)) notes = notes.find(entry => entry?.version === version)?.note;
  if (typeof notes !== "string") return [];
  return notes.slice(0, 16000)
    .replace(/<(?:br|\/?(?:li|p|h[1-6]))\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .split(/\r?\n/)
    .map(line => line.trim().replace(/^(?:[-*•]|\d+\.)\s+/, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|`/g, ""))
    .filter(line => line && !/^(?:#|what['’]s (?:new|changed)|full changelog|https?:)/i.test(line))
    .slice(0, 4)
    .map(line => line.length > 130 ? line.slice(0, 129).trimEnd() + "…" : line);
}

class AppUpdater {
  constructor({
    log = () => {}, onChange = () => {}, netFetch, native,
    mode = updateMode(app.isPackaged, process.platform, macOta === true, process.env.APPIMAGE),
  }) {
    this.log = log;
    this.onChange = onChange;
    this.netFetch = netFetch;
    this.status = "idle";
    this.version = null;
    this.releaseNotes = [];
    this.percent = 0;
    this.error = "";
    this.autoUpdater = null;
    this.supported = mode !== "off";
    if (mode === "install") this.setUpAutoUpdater(native);
  }

  setUpAutoUpdater(autoUpdater = require("electron-updater").autoUpdater) {
    this.autoUpdater = autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;
    autoUpdater.disableWebInstaller = true; // we only ship full installers
    autoUpdater.autoInstallOnAppQuit = false; // would surprise someone with an admin prompt on shutdown
    autoUpdater.logger = {
      info: (message) => this.log(`updater: ${message}`),
      warn: (message) => this.log(`updater: ${message}`),
      error: (message) => this.log(`updater: ${message}`),
      debug: () => {},
    };
    // Test hook, limited to this computer: lets CI exercise a real update end to end.
    const feed = process.env.OFFICE_SPEAKER_UPDATE_URL;
    if (feed && /^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(feed) && URL.canParse(feed)) {
      autoUpdater.setFeedURL({ provider: "generic", url: feed });
    }

    autoUpdater.on("checking-for-update", () => this.set({ status: "checking", error: "" }));
    autoUpdater.on("update-available", (info) => this.set({ status: "downloading", version: info.version, percent: 0,
      releaseNotes: releaseHighlights(info.releaseNotes, info.version) }));
    autoUpdater.on("update-not-available", () => this.set({ status: "current", version: null, percent: 0 }));
    autoUpdater.on("download-progress", (progress) => this.set({ percent: Math.round(progress.percent) }));
    autoUpdater.on("update-downloaded", (info) => this.set({ status: "ready", version: info.version, percent: 100,
      releaseNotes: info.releaseNotes ? releaseHighlights(info.releaseNotes, info.version)
        : this.version === info.version ? this.releaseNotes : [] }));
    autoUpdater.on("error", (error) => {
      this.log(`updater: ${error?.message ?? error}`);
      const action = this.status === "installing" ? "install" : this.status === "downloading" ? "download" : "check for";
      this.set({ status: "error", error: `Couldn't ${action} updates. Try again later.` });
    });
  }

  set(patch) {
    Object.assign(this, patch);
    this.onChange();
  }

  state() {
    return {
      supported: this.supported,
      status: this.status,
      version: this.version,
      releaseNotes: this.releaseNotes,
      percent: this.percent,
      error: this.error,
      canInstall: Boolean(this.autoUpdater),
    };
  }

  start() {
    if (!this.supported) return;
    setTimeout(() => this.check(), FIRST_CHECK_MS);
    setInterval(() => this.check(), CHECK_EVERY_MS);
  }

  async check() {
    if (!this.supported || !["idle", "available", "current", "error"].includes(this.status)) return;
    this.set({ status: "checking", error: "", percent: 0, version: null, releaseNotes: [] });
    if (this.autoUpdater) {
      try {
        const result = await this.autoUpdater.checkForUpdates();
        await result?.downloadPromise;
      } catch (error) {
        if (this.status !== "error") {
          this.log(`updater: ${error.message}`);
          this.set({ status: "error", error: "Couldn't download updates. Try again later." });
        }
      }
      return;
    }
    try {
      const response = await this.netFetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/vnd.github+json", "User-Agent": `OfficeSpeaker/${app.getVersion()}` },
      });
      if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
      const { tag_name: tag, body } = await response.json();
      if (tag && isNewer(tag, app.getVersion())) this.set({ status: "available", version: tag.replace(/^v/, ""), releaseNotes: releaseHighlights(body, tag) });
      else this.set({ status: "current" });
    } catch (error) {
      this.log(`updater: ${error.message}`);
      this.set({ status: "error", error: "Couldn't check for updates." });
    }
  }

  /** Ad-hoc Mac builds must first migrate using the release page. */
  install() {
    if (this.autoUpdater && this.status === "ready") {
      this.log(`updater: installing ${this.version}`);
      this.set({ status: "installing" });
      try {
        this.autoUpdater.quitAndInstall(true, true);
      } catch (error) {
        this.log(`updater: ${error.message}`);
        this.set({ status: "error", error: "Couldn't install the update. Check again to retry." });
      }
    } else if (!this.autoUpdater && this.status === "available") {
      shell.openExternal(RELEASES_URL);
    }
  }
}

module.exports = { AppUpdater, isNewer, updateMode };
