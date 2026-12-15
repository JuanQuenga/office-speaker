export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "officespeaker.juanquenga.com") {
      url.hostname = "speaker.juanquenga.com";
      url.protocol = "https:";
      return Response.redirect(url, 308);
    }
    return env.ASSETS.fetch(request);
  },
};
