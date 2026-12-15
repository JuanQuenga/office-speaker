"use strict";

const SEARCH = "https://nominatim.openstreetmap.org/search";

function location(lat, lon, city, region) {
  if (!city || !String(lat ?? "").trim() || !String(lon ?? "").trim() ||
      !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180)) return null;
  return {
    latitude: Number(lat).toFixed(2),
    longitude: Number(lon).toFixed(2),
    area: [...new Set([city, region].filter(Boolean))].join(", "),
  };
}

class RadioLocation {
  constructor(request, userAgent) {
    this.request = request;
    this.userAgent = userAgent;
    this.nextSearch = 0;
    this.expires = 0;
    this.detectedArea = "";
  }

  async json(url) {
    const response = await this.request(url, {
      headers: { "User-Agent": this.userAgent },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Location service unavailable.");
    return response.json();
  }

  async manual(input) {
    const query = input.trim();
    if (!query) return null;
    if (query.length > 100) throw new Error("Enter a shorter city name or ZIP code.");
    if (Date.now() < this.nextSearch) throw new Error("Wait a moment and try again.");
    this.nextSearch = Date.now() + 1100;
    const params = new URLSearchParams({
      format: "jsonv2", limit: "1", addressdetails: "1",
      ...(/^\d{5}$/.test(query) ? { postalcode: query, countrycodes: "us" } : { q: query }),
    });
    const [match] = await this.json(SEARCH + "?" + params).catch(() => {
      throw new Error("Couldn't look up that location. Check your connection and try again.");
    });
    const a = match?.address ?? {};
    const place = location(match?.lat, match?.lon, a.city || a.town || a.village || a.municipality || a.county || match?.name, a.state || a.country);
    if (!place) throw new Error("Location not found. Try a city and state or a US ZIP code.");
    return { query, ...place };
  }

  // Share one lookup across phones and desktop. Cache failures briefly too.
  automatic() {
    if (Date.now() >= this.expires) {
      this.expires = Date.now() + 3600000;
      this.detectedArea = "";
      this.lookup = this.json("https://get.geojs.io/v1/ip/geo.json")
        .then((data) => {
          const place = location(data.latitude, data.longitude, data.city, data.region);
          if (!place) throw new Error();
          this.detectedArea = place.area;
          return place;
        })
        .catch(() => {
          this.expires = Date.now() + 30000;
          throw new Error("Couldn't detect the speaker location. Choose Change location to enter a city or ZIP.");
        });
    }
    return this.lookup;
  }
}

module.exports = { RadioLocation };
