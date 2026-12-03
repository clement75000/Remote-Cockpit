"""Records what an output device plays (WASAPI loopback) to a WAV until 'q' arrives on stdin.

Usage: python audio_rec.py <out.wav> <device name substring>
Prints the epoch ms of the first captured block, for lining up with the video.

Uses PyAudioWPatch: soundcard's loopback dropped about half the audio as exact-zero gaps
("data discontinuity in recording") and padded the file past real time, so the sound stuttered
and drifted behind the picture.
"""
import sys
import threading
import time
import wave

import pyaudiowpatch as pa

out_path, device_hint = sys.argv[1], sys.argv[2]
FRAMES = 1024

p = pa.PyAudio()
dev = next(
    d for d in p.get_loopback_device_info_generator() if device_hint.lower() in d["name"].lower()
)
rate, channels = int(dev["defaultSampleRate"]), int(dev["maxInputChannels"])
stop = threading.Event()
threading.Thread(target=lambda: (sys.stdin.read(1), stop.set()), daemon=True).start()

stream = p.open(
    format=pa.paInt16,
    channels=channels,
    rate=rate,
    input=True,
    input_device_index=dev["index"],
    frames_per_buffer=FRAMES,
)
with wave.open(out_path, "wb") as wav:
    wav.setnchannels(channels)
    wav.setsampwidth(2)
    wav.setframerate(rate)
    start = None
    written = 0
    while not stop.is_set():
        data = stream.read(FRAMES, exception_on_overflow=False)
        now = time.time()
        if start is None:
            start = now - FRAMES / rate
            print(f"audio-start {int(start * 1000)}", flush=True)
        # Loopback delivers nothing while the device plays silence (a parked, quiet sim): fill that
        # time with silence so the file stays as long as the wall clock and in sync with the video.
        gap = int((now - start) * rate) - FRAMES - written
        if gap > rate // 20:
            wav.writeframes(bytes(gap * channels * 2))
            written += gap
        wav.writeframes(data)
        written += FRAMES
stream.close()
p.terminate()
