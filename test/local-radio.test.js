const test = require("node:test");
const assert = require("node:assert/strict");
const { RadioLocation } = require("../src/location");
const { RadioDirectory } = require("../src/radio");
const { RemoteServer } = require("../src/remote");

test("automatic lookup is shared and keeps only the area and rounded coordinates", async () => {
  let calls = 0;
  const service = new RadioLocation(async () => {
    calls++;
    return Response.json({ city: "Detroit", region: "Michigan", latitude: "42.331", longitude: "-83.046", ip: "192.0.2.1" });
  });
  const [a, b] = await Promise.all([service.automatic(), service.automatic()]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  assert.equal(service.detectedArea, a.area);
  assert.deepEqual(a, { area: "Detroit, Michigan", latitude: "42.33", longitude: "-83.05" });
});

test("bad coordinates and unknown cities give actionable errors", async () => {
  const service = new RadioLocation(async () => Response.json([]));
  await assert.rejects(service.automatic(), /Change location/);
  await assert.rejects(service.manual("unknown"), /not found/);
});

test("US ZIP retains leading zeroes, city input is encoded and blank restores auto", async () => {
  for (const query of ["02108", "Boston, MA"]) {
    const service = new RadioLocation(async (url) => {
      const params = new URL(url).searchParams;
      assert.equal(params.get("q") ?? params.get("postalcode"), query);
      if (query === "02108") assert.equal(params.get("countrycodes"), "us");
      return Response.json([{ lat: "42.36", lon: "-71.06", address: { city: "Boston", state: "Massachusetts" } }]);
    });
    const place = await service.manual(query);
    assert.equal(place.area, "Boston, Massachusetts");
    assert.equal(place.query, query);
    assert.equal(await service.manual(" "), null);
  }
});

test("nearby applies distance and normal playback filters", async () => {
  const directory = new RadioDirectory({});
  directory.request = async (path, params) => {
    assert.equal(path, "/stations/search");
    assert.equal(params.geo_distance, 50000);
    assert.equal(params.geo_lat, "42.33");
    assert.equal(params.geo_long, "-83.05");
    const row = { stationuuid: "1", name: "Test FM", url: "https://example.com/live", codec: "MP3" };
    return [
      row, { ...row, geo_lat: 42.53, geo_long: -83.05 },
      { ...row, geo_lat: 42.43, geo_long: -83.05 },
      { ...row, name: "Closest", geo_lat: "42.33", geo_long: "-83.05" },
      { ...row, name: "Too far", geo_lat: 43, geo_long: -83.05 },
      { ...row, name: "Unsupported", geo_lat: 42.33, geo_long: -83.05, hls: 1 },
    ];
  };
  const stations = await directory.nearby({ latitude: "42.33", longitude: "-83.05" });
  assert.deepEqual(stations.map((s) => s.name), ["Closest", "Test FM"]);
  assert.deepEqual(stations.map(s => s.distanceKm), [0, 11.1]);
});

test("phone requests use the speaker location and cannot supply coordinates", async (t) => {
  const server = new RemoteServer({
    search: async (params) => {
      assert.deepEqual(params, { local: true, q: undefined, tag: undefined });
      return { area: "Detroit, Michigan", stations: [] };
    },
  }, { lan: false });
  await server.start();
  t.after(() => server.stop());
  const response = await fetch(server.localUrl("/api/radio?local=1&latitude=1&longitude=2"));
  assert.deepEqual(await response.json(), { area: "Detroit, Michigan", stations: [] });
});
