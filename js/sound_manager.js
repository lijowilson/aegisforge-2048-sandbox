// Synthesizes the "swish" that plays whenever tiles actually move.
//
// The clip is generated at runtime as a base64 WAV data URI, so the game
// keeps no binary audio asset and never touches the network. Everything in
// here is deliberately ES5 and DOM free (only optionally using Audio and
// btoa when the host provides them) so the file can be loaded in a bare
// sandbox.
function SoundManager() {
  this.cache = {};
}

// Audio is unavailable in some sandboxes (and while unit tests poke at the
// pure synthesis helpers), so each entry point guards on this.
SoundManager.prototype.supported = function () {
  return typeof Audio !== "undefined";
};

// Build a short swish: 8 kHz mono 8-bit noise whose envelope fades in,
// peaks near the middle and decays back to silence.
SoundManager.prototype.buildSwish = function () {
  var sampleRate = 8000;
  var duration   = 0.12;
  var total      = Math.round(sampleRate * duration);
  var header     = 44;
  var bytes      = new Uint8Array(header + total);
  var view       = new DataView(bytes.buffer);
  var samples    = new Int8Array(total);

  var noise = 1337;
  var low   = 0;
  var peak  = 0;

  for (var i = 0; i < total; i++) {
    var progress = i / (total - 1);              // 0 .. 1 across the clip
    var envelope = Math.sin(Math.PI * progress); // rises, then decays
    envelope     = Math.pow(envelope, 1.6);      // snappier tail

    noise = (noise * 1103515245 + 12345) & 0x7fffffff;
    var white = ((noise >> 8) & 0xffff) / 65535 * 2 - 1;

    // A one-pole low pass turns the white noise into a "whoosh".
    low = low * 0.55 + white * 0.45;

    var value = Math.round(low * envelope * 100);
    samples[i] = value;
    bytes[header + i] = value + 128;  // 8-bit WAV uses unsigned PCM, centered on 128
    if (Math.abs(value) > peak) peak = Math.abs(value);
  }

  // Canonical 44-byte RIFF/WAVE header for 8-bit mono PCM.
  this.writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + total, true);
  this.writeAscii(view, 8, "WAVE");
  this.writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);        // PCM sub-chunk size
  view.setUint16(20, 1, true);         // PCM format
  view.setUint16(22, 1, true);         // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate (8-bit mono)
  view.setUint16(32, 1, true);         // block align
  view.setUint16(34, 8, true);         // bits per sample
  this.writeAscii(view, 36, "data");
  view.setUint32(40, total, true);

  return {
    uri:        this.encodeDataUri(bytes),
    samples:    samples,
    bytes:      bytes,
    sampleRate: sampleRate,
    peak:       peak
  };
};

// Write ASCII text into a DataView without needing TextEncoder or the DOM.
SoundManager.prototype.writeAscii = function (view, offset, text) {
  for (var i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
};

// Encode raw WAV bytes as a data URI, preferring the browser's btoa.
SoundManager.prototype.encodeDataUri = function (bytes) {
  var binary = "";
  for (var i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return "data:audio/wav;base64," + this.toBase64(binary);
};

SoundManager.prototype.toBase64 = function (binary) {
  if (typeof btoa === "function") return btoa(binary);

  var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" +
                 "0123456789+/";
  var out = "";

  for (var i = 0; i < binary.length; i += 3) {
    var a = binary.charCodeAt(i);
    var b = i + 1 < binary.length ? binary.charCodeAt(i + 1) : 0;
    var c = i + 2 < binary.length ? binary.charCodeAt(i + 2) : 0;

    out += alphabet.charAt(a >> 2);
    out += alphabet.charAt(((a & 3) << 4) | (b >> 4));
    out += i + 1 < binary.length ?
      alphabet.charAt(((b & 15) << 2) | (c >> 6)) : "=";
    out += i + 2 < binary.length ? alphabet.charAt(c & 63) : "=";
  }

  return out;
};

// Play the swish. Returns true when playback was attempted.
SoundManager.prototype.playSwish = function () {
  if (!this.supported()) return false;

  if (!this.cache.swish) {
    try {
      this.cache.swish = this.buildSwish().uri;
    } catch (error) {
      // Synthesis/encoding failed (e.g. a host service threw); leave the
      // cache empty so the next request retries instead of staying silent.
      this.cache.swish = null;
      return false;
    }
  }

  var audio;
  try {
    audio = new Audio(this.cache.swish);
    audio.volume = 0.35;
    var playing = audio.play();
    if (playing && typeof playing.catch === "function") playing.catch(function () {});
    return true;
  } catch (error) {
    // Browsers may block autoplay without a gesture, and a stubbed Audio
    // may refuse playback; either way the game simply stays silent.
    return false;
  }
};
