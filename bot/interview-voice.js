"use strict";

const { Readable } = require("node:stream");
const {
  joinVoiceChannel, entersState, VoiceConnectionStatus, createAudioPlayer,
  AudioPlayerStatus, createAudioResource, StreamType, EndBehaviorType,
  NoSubscriberBehavior
} = require("@discordjs/voice");
const prism = require("prism-media");

function wavFromPcm(pcm, sampleRate = 48000, channels = 2) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8); header.write("fmt ", 12); header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32); header.writeUInt16LE(16, 34);
  header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function openAiSpeech(text, apiKey, model = process.env.INTERVIEW_TTS_MODEL || "gpt-4o-mini-tts") {
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ model, voice: process.env.INTERVIEW_TTS_VOICE || "alloy", input: text, response_format: "opus" })
  });
  if (!response.ok) throw new Error("TTS request failed (" + response.status + "): " + (await response.text()).slice(0, 250));
  return Buffer.from(await response.arrayBuffer());
}

async function transcribePcm(pcm, apiKey, model = process.env.INTERVIEW_STT_MODEL || "whisper-1") {
  const form = new FormData();
  form.append("file", new Blob([wavFromPcm(pcm)], { type: "audio/wav" }), "answer.wav");
  form.append("model", model);
  form.append("language", "ru");
  form.append("response_format", "json");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST", headers: { Authorization: "Bearer " + apiKey }, body: form
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Speech transcription failed (" + response.status + "): " + String(payload.error?.message || "unknown error").slice(0, 250));
  return String(payload.text || "").trim();
}

function createVoiceService({ apiKey = process.env.OPENAI_API_KEY, logger = console } = {}) {
  let connection = null;
  let player = null;
  let receiver = null;
  let activeUserId = null;

  async function connect(channel) {
    if (!apiKey) throw new Error("OPENAI_API_KEY is missing.");
    if (!channel || !channel.guild || !channel.isVoiceBased()) throw new Error("Interview voice channel is unavailable.");
    if (connection) await disconnect();
    connection = joinVoiceChannel({
      channelId: channel.id, guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfDeaf: false, selfMute: false
    });
    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    connection.subscribe(player);
    receiver = connection.receiver;
    return connection;
  }

  async function speak(text) {
    if (!connection || !player) throw new Error("Voice connection is not ready.");
    const opus = await openAiSpeech(text, apiKey);
    const resource = createAudioResource(Readable.from([opus]), { inputType: StreamType.OggOpus });
    const done = new Promise((resolve, reject) => {
      const onIdle = () => { cleanup(); resolve(); };
      const onError = error => { cleanup(); reject(error); };
      const cleanup = () => { player.off(AudioPlayerStatus.Idle, onIdle); player.off("error", onError); };
      player.once(AudioPlayerStatus.Idle, onIdle);
      player.once("error", onError);
    });
    player.play(resource);
    await done;
  }

  async function capturePcm(userId, { startTimeoutMs = 10_000, maxDurationMs = 90_000, silenceMs = 1_800 } = {}) {
    if (!receiver) throw new Error("Voice receiver is not ready.");
    if (activeUserId) throw new Error("Another candidate is already being recorded.");
    activeUserId = userId;
    const opusStream = receiver.subscribe(userId, {
      end: { behavior: EndBehaviorType.AfterSilence, duration: silenceMs }
    });
    const decoder = new prism.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 });
    const chunks = [];
    let size = 0;
    let started = false;
    let settled = false;
    let startTimer, maxTimer;
    try {
      return await new Promise((resolve, reject) => {
        const cleanup = () => {
          clearTimeout(startTimer); clearTimeout(maxTimer);
          opusStream.unpipe(decoder);
          opusStream.destroy(); decoder.destroy();
          activeUserId = null;
        };
        const finish = error => {
          if (settled) return;
          settled = true;
          cleanup();
          if (error) reject(error);
          else resolve(size ? Buffer.concat(chunks, size) : null);
        };
        startTimer = setTimeout(() => finish(null), startTimeoutMs);
        maxTimer = setTimeout(() => finish(new Error("Candidate speech exceeded the 90-second safety limit.")), maxDurationMs);
        decoder.on("data", chunk => {
          if (!started) { started = true; clearTimeout(startTimer); }
          size += chunk.length;
          if (size > 48_000 * 2 * 2 * 90) return finish(new Error("Audio buffer exceeded the safety limit."));
          chunks.push(Buffer.from(chunk));
        });
        decoder.once("end", () => finish(null));
        decoder.once("error", finish);
        opusStream.once("error", finish);
        opusStream.pipe(decoder);
      });
    } catch (error) {
      activeUserId = null;
      throw error;
    }
  }

  async function answer(userId) {
    const pcm = await capturePcm(userId);
    if (!pcm) return "";
    return transcribePcm(pcm, apiKey);
  }

  async function disconnect() {
    try { player?.stop(true); } catch {}
    try { connection?.destroy(); } catch {}
    connection = null; player = null; receiver = null; activeUserId = null;
  }

  return { connect, speak, capturePcm, answer, disconnect, get connected() { return Boolean(connection && connection.state.status === VoiceConnectionStatus.Ready); } };
}

module.exports = { wavFromPcm, openAiSpeech, transcribePcm, createVoiceService };
