const test = require("node:test");
const assert = require("node:assert/strict");
const { SpotifyPlayback } = require("../src/spotify-playback");

const uri = "spotify:track:2JRo0gjbX4GrCqBYdRohoo";
const playing = `I playing ${uri} "Chosen song" by "Artist" [0:00 / 2:46]`;

function fixture(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const commands = [];
  const player = new SpotifyPlayback((...args) => commands.push(args), () => {});
  return { player, commands };
}

test("incomplete metadata triggers bounded reads without changing playback", t => {
  const { player, commands } = fixture(t);
  assert.equal(player.track({ uri: "", decorations: {} }), null);
  for (let i = 0; i < 5; i++) {
    assert.equal(player.track({ uri }).title, "Spotify track");
    t.mock.timers.tick(2500);
  }
  assert.deepEqual(commands, [["get_state"], ["get_state"]]);
  player.track({ uri, decorations: { identity: { name: "Chosen song" } } });
  assert.equal(player.track({ uri }).title, "Chosen song");
  assert.equal(player.track({ uri: uri + "2" }).title, "Spotify track");
  player.reset();
  t.mock.timers.tick(5000);
  assert.equal(commands.length, 2);
});

test("only an explicit retry starts the original track after an error skip", t => {
  const { player, commands } = fixture(t);
  player.logLine(playing);
  player.logLine("trackErrorCallback invoked - track: spotify:track:other, error: 8001");
  assert.equal(player.retry(), false);
  player.logLine("reason_end: trackerror");
  player.logLine(playing.replace("Chosen song", "Next song").replace("2JR", "3JR"));
  player.logLine("reason_end: trackerror");
  assert.equal(player.failed.title, "Chosen song");
  assert.deepEqual(commands, []);
  assert.equal(player.retry(), true);
  assert.equal(player.retry(), false);
  assert.deepEqual(commands, [["play", { uri }]]);
});

test("normal skips, elapsed retries and sign-out cannot replay stale selections", t => {
  const { player, commands } = fixture(t);
  player.logLine(playing);
  player.logLine("reason_end: fwdbtn");
  player.logLine("reason_end: trackerror");
  assert.equal(player.retry(), false);
  for (const clear of [() => t.mock.timers.tick(30000), () => player.reset()]) {
    player.logLine(playing);
    player.logLine("reason_end: trackerror");
    clear();
    assert.equal(player.retry(), false);
  }
  assert.deepEqual(commands, []);
});

test("a logged title only fills in the matching URI, in either event order", t => {
  const { player } = fixture(t);
  const updates = [];
  player.changed = track => updates.push(track.title);
  player.track({ uri });
  player.logLine(playing);
  assert.deepEqual(updates, ["Chosen song"]);
  player.reset();
  player.logLine(playing);
  assert.equal(player.track({ uri }).title, "Chosen song");
  assert.equal(player.track({ uri: uri.replace("2JR", "3JR") }).title, "Spotify track");
});

test("copied playback history distinguishes an actual stream start from queue lookups", () => {
  const { SpotifyDiagnostics } = require("../src/spotify-diagnostics");
  const history = new SpotifyDiagnostics();
  history.event({ type: "playback_state", item: { uri }, options: { shuffle: false } });
  for (let i = 0; i < 600; i++) {
    history.line("mdata: Active error backoff for extension kind PLAYBACK_TRAIT entity URI spotify:track:queued");
    history.line("list_transform::resolvePlaybackRequestForItem uri=spotify:track:queued");
  }
  history.line(`StreamReporter: sendStreamStart: stream_id=private, content_uri=${uri}, media_type=audio`);
  history.event({ type: "options_changed", options: { shuffle: true } });
  history.line("trackErrorCallback invoked - track: spotify:track:other, error: 8001");
  history.line("reason_end: trackerror");
  assert.deepEqual(history.entries.map(entry => entry.slice(25)), [
    `playback_state shuffle=false ${uri} title missing`,
    "Soloist PLAYBACK_TRAIT backoff",
    `Soloist stream started ${uri}`,
    "options_changed shuffle=true",
    "Soloist track error 8001",
    "Soloist ending reason=trackerror",
  ]);
});

test("explicit reset clears the separate playback cache and preserves the speaker identity", async t => {
  const fs = require("node:fs/promises");
  const path = require("node:path");
  const { SoloistInstall } = require("../src/soloist");
  const root = await fs.mkdtemp(path.join(require("node:os").tmpdir(), "speaker-reset-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const install = new SoloistInstall(root);
  await fs.mkdir(install.dataDir);
  await fs.mkdir(install.cacheDir);
  await fs.writeFile(path.join(install.dataDir, ".device_id"), "speaker");
  await fs.writeFile(path.join(install.dataDir, "session"), "listener");
  await fs.writeFile(path.join(install.cacheDir, "audio"), "cached");
  await install.resetSession();
  assert.deepEqual(await fs.readdir(install.dataDir), [".device_id"]);
  assert.deepEqual(await fs.readdir(install.cacheDir), ["audio"]);
  await install.resetSession({ clearCache: true });
  await install.resetSession({ clearCache: true });
  await assert.rejects(fs.stat(install.cacheDir), { code: "ENOENT" });
  assert.equal(await fs.readFile(path.join(install.dataDir, ".device_id"), "utf8"), "speaker");
});

test("an untitled selection can be retried only after a matching playback failure", t => {
  const { player, commands } = fixture(t);
  player.track({ uri });
  player.logLine("mdata: Active error backoff for extension kind PLAYBACK_TRAIT entity URI " + uri);
  player.logLine("trackErrorCallback invoked - track: " + uri.replace("2JR", "3JR") + ", error: 8001");
  player.logLine("reason_end: trackerror");
  assert.equal(player.retry(), false);
  player.logLine("trackErrorCallback invoked - track: " + uri + ", error: 8001");
  assert.equal(player.retry(), false);
  player.logLine("reason_end: trackerror");
  assert.equal(player.failed.title, "");
  assert.equal(player.retry(), true);
  assert.deepEqual(commands, [["play", { uri }]]);
});
