import { CLIP_URLS } from './rideData';

interface ClipEntry {
  index: number;
  url: string;
  frameCount: number;
  blobs: (Blob | undefined)[];
  avail: number;
  started: boolean;
  done: boolean;
  failed: boolean;
  worker: Worker | null;
}

const ENCODER_WORKER_SRC = `
self.onmessage = async (e) => {
  const { id, bitmap, width, height } = e.data;
  try {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2d context');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
    self.postMessage({ id, blob });
  } catch (err) {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    self.postMessage({ id, error: String(err) });
  }
};
`;

const DEMUX_WORKER_SRC = `
importScripts('https://unpkg.com/mp4box@0.5.2/dist/mp4box.all.min.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

self.onmessage = async (e) => {
  const { clipIndex, url, outW, outH } = e.data;
  let encoderWorkers = [];
  let encoderBlobUrl = null;
  let decoder = null;

  try {
    if (typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      self.postMessage({ type: 'fail', clipIndex, reason: 'WebCodecs unsupported' });
      return;
    }

    encoderBlobUrl = URL.createObjectURL(new Blob([${JSON.stringify(ENCODER_WORKER_SRC)}], { type: 'application/javascript' }));
    const ENC_COUNT = 3;
    const encBusy = [];
    const pendingEnc = new Map();
    let encInFlight = 0;

    for (let i = 0; i < ENC_COUNT; i++) {
      const w = new Worker(encoderBlobUrl);
      encBusy.push(0);
      w.onmessage = (ev) => {
        const { id, blob, error } = ev.data;
        encBusy[i] = Math.max(0, encBusy[i] - 1);
        encInFlight = Math.max(0, encInFlight - 1);
        const resolve = pendingEnc.get(id);
        if (resolve) pendingEnc.delete(id);
        if (blob) {
          self.postMessage({ type: 'frame', clipIndex, frameIndex: id, blob });
        } else {
          self.postMessage({ type: 'frame-skip', clipIndex, frameIndex: id, error });
        }
        if (resolve) resolve();
      };
      encoderWorkers.push(w);
    }

    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buffer = await res.arrayBuffer();

    const mp4boxfile = MP4Box.createFile();
    let track = null;
    const samples = [];

    const infoPromise = new Promise((resolve, reject) => {
      mp4boxfile.onError = (err) => reject(err);
      mp4boxfile.onReady = (info) => {
        track = info.videoTracks && info.videoTracks[0];
        if (!track) {
          reject(new Error('No video track'));
          return;
        }
        mp4boxfile.setExtractionOptions(track.id, null, { nbSamples: 100000 });
        mp4boxfile.start();
        resolve(track);
      };
      mp4boxfile.onSamples = (_id, _user, sList) => {
        for (let i = 0; i < sList.length; i++) samples.push(sList[i]);
      };
    });

    const ab = buffer;
    ab.fileStart = 0;
    mp4boxfile.appendBuffer(ab);
    mp4boxfile.flush();
    await infoPromise;

    const trak = mp4boxfile.getTrackById(track.id);
    let description = undefined;
    try {
      const entry = trak.mdia.minf.stbl.stsd.entries[0];
      const box = entry && (entry.avcC || entry.hvcC || entry.vpcC || entry.av1C);
      if (box) {
        const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
        box.write(stream);
        description = new Uint8Array(stream.buffer, 8);
      }
    } catch (_err) {
      description = undefined;
    }

    const totalFrames = samples.length;
    self.postMessage({ type: 'meta', clipIndex, frameCount: totalFrames });

    const config = {
      codec: track.codec,
      codedWidth: track.track_width || track.video?.width || 1920,
      codedHeight: track.track_height || track.video?.height || 1080,
      ...(description ? { description } : {}),
    };

    const support = await VideoDecoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (!support || !support.supported) {
      self.postMessage({ type: 'fail', clipIndex, reason: 'Codec unsupported' });
      return;
    }

    let nextOutIndex = 0;
    const decodeWaiters = [];

    decoder = new VideoDecoder({
      output: (frame) => {
        const idx = nextOutIndex++;
        const p = (async () => {
          try {
            const bitmap = await createImageBitmap(frame);
            frame.close();
            while (encInFlight >= 16) {
              await wait(8);
            }
            let best = 0;
            for (let i = 1; i < ENC_COUNT; i++) {
              if (encBusy[i] < encBusy[best]) best = i;
            }
            encBusy[best]++;
            encInFlight++;
            encoderWorkers[best].postMessage({ id: idx, bitmap, width: outW, height: outH }, [bitmap]);
          } catch (err) {
            try { frame.close(); } catch (_e) {}
            self.postMessage({ type: 'frame-skip', clipIndex, frameIndex: idx, error: String(err) });
          }
        })();
        decodeWaiters.push(p);
      },
      error: (err) => {
        self.postMessage({ type: 'fail', clipIndex, reason: String(err) });
      },
    });

    decoder.configure(config);

    for (let i = 0; i < totalFrames; i++) {
      const sample = samples[i];
      const chunk = new EncodedVideoChunk({
        type: sample.is_sync ? 'key' : 'delta',
        timestamp: (sample.cts * 1e6) / sample.timescale,
        duration: (sample.duration * 1e6) / sample.timescale,
        data: sample.data,
      });
      while (decoder.decodeQueueSize >= 6 || encInFlight >= 16) {
        await wait(8);
      }
      decoder.decode(chunk);
    }

    await decoder.flush();
    await Promise.allSettled(decodeWaiters);
    while (encInFlight > 0) {
      await wait(12);
    }
    self.postMessage({ type: 'done', clipIndex });
  } catch (err) {
    self.postMessage({ type: 'fail', clipIndex, reason: String(err) });
  } finally {
    try { if (decoder && decoder.state !== 'closed') decoder.close(); } catch (_e) {}
    encoderWorkers.forEach((w) => { try { w.terminate(); } catch (_e) {} });
    if (encoderBlobUrl) URL.revokeObjectURL(encoderBlobUrl);
  }
};
`;

export class FlightCache {
  private clips: ClipEntry[];
  private lru = new Map<string, ImageBitmap>();
  private maxLru: number;
  private outW: number;
  private outH: number;
  private decoding = new Set<string>();
  private maxDecodeInFlight = 6;
  private workerBlobUrl: string | null = null;
  private batchIndex = 0;
  private readonly batches: number[][] = [[0, 1], [2, 3], [4]];
  private destroyed = false;

  constructor() {
    const shortSide = typeof window !== 'undefined' ? Math.min(window.innerWidth, window.innerHeight) : 900;
    const isSmall = shortSide < 820;
    this.maxLru = isSmall ? 40 : 70;
    this.outW = isSmall ? 1280 : 1600;
    this.outH = isSmall ? 720 : 900;

    this.clips = CLIP_URLS.map((url, index) => ({
      index,
      url,
      frameCount: 0,
      blobs: [],
      avail: 0,
      started: false,
      done: false,
      failed: false,
      worker: null,
    }));
  }

  public start(): void {
    if (this.destroyed || typeof window === 'undefined' || typeof Worker === 'undefined') return;
    if (typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') return;

    this.workerBlobUrl = URL.createObjectURL(new Blob([DEMUX_WORKER_SRC], { type: 'application/javascript' }));
    this.startNextBatch();
  }

  private startNextBatch(): void {
    if (this.destroyed || this.batchIndex >= this.batches.length) return;
    const batch = this.batches[this.batchIndex++];
    let remaining = batch.length;

    const onOneFinished = () => {
      remaining--;
      if (remaining <= 0 && !this.destroyed) {
        this.startNextBatch();
      }
    };

    for (const clipIdx of batch) {
      this.startClip(clipIdx, onOneFinished);
    }
  }

  private startClip(clipIndex: number, onFinish: () => void): void {
    const clip = this.clips[clipIndex];
    if (!clip || clip.started || !this.workerBlobUrl) {
      onFinish();
      return;
    }
    clip.started = true;
    const worker = new Worker(this.workerBlobUrl);
    clip.worker = worker;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      worker.terminate();
      clip.worker = null;
      onFinish();
    };

    worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'meta') {
        clip.frameCount = msg.frameCount;
        clip.blobs = new Array(msg.frameCount);
      } else if (msg.type === 'frame') {
        clip.blobs[msg.frameIndex] = msg.blob;
        while (clip.avail < clip.blobs.length && clip.blobs[clip.avail]) {
          clip.avail++;
        }
      } else if (msg.type === 'done') {
        clip.done = true;
        finish();
      } else if (msg.type === 'fail') {
        clip.failed = true;
        finish();
      }
    };

    worker.onerror = () => {
      clip.failed = true;
      finish();
    };

    worker.postMessage({
      clipIndex,
      url: clip.url,
      outW: this.outW,
      outH: this.outH,
    });
  }

  private key(clipIndex: number, frameIndex: number): string {
    return `${clipIndex}:${frameIndex}`;
  }

  private touchLru(k: string, bitmap: ImageBitmap): void {
    this.lru.delete(k);
    this.lru.set(k, bitmap);
    while (this.lru.size > this.maxLru) {
      const oldestKey = this.lru.keys().next().value;
      if (oldestKey === undefined) break;
      const old = this.lru.get(oldestKey);
      this.lru.delete(oldestKey);
      if (old && typeof old.close === 'function') old.close();
    }
  }

  private requestDecode(clipIndex: number, frameIndex: number): void {
    if (this.destroyed || this.decoding.size >= this.maxDecodeInFlight) return;
    const clip = this.clips[clipIndex];
    if (!clip || frameIndex < 0 || frameIndex >= clip.blobs.length) return;
    const blob = clip.blobs[frameIndex];
    if (!blob) return;
    const k = this.key(clipIndex, frameIndex);
    if (this.lru.has(k) || this.decoding.has(k)) return;

    this.decoding.add(k);
    createImageBitmap(blob)
      .then((bmp) => {
        if (this.destroyed) {
          bmp.close();
          return;
        }
        this.touchLru(k, bmp);
      })
      .catch(() => {
        // Ignore single-frame decode failures; fallback still stays visible underneath.
      })
      .finally(() => {
        this.decoding.delete(k);
      });
  }

  public prefetchWindow(clipIndex: number, shownFrame: number, targetFrame: number): void {
    const clip = this.clips[clipIndex];
    if (!clip || clip.frameCount <= 0) return;

    const maxIdx = clip.frameCount - 1;
    const start = Math.max(0, Math.min(shownFrame, targetFrame));
    const end = Math.min(maxIdx, Math.max(shownFrame, targetFrame) + 12);

    // Prioritize frames between shown and target, plus boundary keyframes
    this.requestDecode(clipIndex, targetFrame);
    this.requestDecode(clipIndex, 0);
    this.requestDecode(clipIndex, maxIdx);
    for (let f = start; f <= end && this.decoding.size < this.maxDecodeInFlight; f++) {
      this.requestDecode(clipIndex, f);
    }
  }

  public getFrame(
    clipIndex: number,
    progress: number
  ): { bitmap: ImageBitmap; frameIndex: number; frameCount: number } | null {
    const clip = this.clips[clipIndex];
    if (!clip || clip.frameCount <= 0) return null;

    const desired = Math.round(Math.max(0, Math.min(1, progress)) * (clip.frameCount - 1));
    const exactKey = this.key(clipIndex, desired);

    if (this.lru.has(exactKey)) {
      const bmp = this.lru.get(exactKey)!;
      this.touchLru(exactKey, bmp);
      this.prefetchWindow(clipIndex, desired, desired);
      return { bitmap: bmp, frameIndex: desired, frameCount: clip.frameCount };
    }

    this.requestDecode(clipIndex, desired);

    // Return nearest decoded bitmap to avoid flicker while scrubbing fast
    let bestBmp: ImageBitmap | null = null;
    let bestDist = Infinity;
    let bestIdx = desired;

    for (let d = 1; d <= 16; d++) {
      const lo = desired - d;
      const hi = desired + d;
      if (lo >= 0) {
        const k = this.key(clipIndex, lo);
        if (this.lru.has(k)) {
          bestBmp = this.lru.get(k)!;
          bestDist = d;
          bestIdx = lo;
          break;
        }
      }
      if (hi < clip.frameCount) {
        const k = this.key(clipIndex, hi);
        if (this.lru.has(k)) {
          bestBmp = this.lru.get(k)!;
          bestDist = d;
          bestIdx = hi;
          break;
        }
      }
    }

    if (bestBmp && bestDist <= 16) {
      this.prefetchWindow(clipIndex, bestIdx, desired);
      return { bitmap: bestBmp, frameIndex: bestIdx, frameCount: clip.frameCount };
    }

    this.prefetchWindow(clipIndex, desired, desired);
    return null;
  }

  public destroy(): void {
    this.destroyed = true;
    for (const clip of this.clips) {
      if (clip.worker) {
        clip.worker.terminate();
        clip.worker = null;
      }
    }
    for (const bmp of this.lru.values()) {
      if (typeof bmp.close === 'function') bmp.close();
    }
    this.lru.clear();
    if (this.workerBlobUrl) {
      URL.revokeObjectURL(this.workerBlobUrl);
      this.workerBlobUrl = null;
    }
  }
}
