import json
import math
import os
import subprocess
import wave
import numpy as np

FFMPEG = r"C:\Users\Dishant\.gemini\antigravity\brain\ec485d84-33f2-4b2a-be37-61f75a67717b\scratch\tools\node_modules\ffmpeg-static\ffmpeg.exe"
COMP_ASSETS = r"d:\Propcinity\brag-output\composition\assets"
WORK_DIR = r"d:\Propcinity\brag-output\work"

SR = 48000
DURATION = 60.0
FPS = 30
TOTAL_SAMPLES = int(SR * DURATION)

def decode_audio(path: str) -> np.ndarray:
    """Decode any audio file (mp3/ogg/wav) to float32 stereo numpy array at 48kHz."""
    cmd = [
        FFMPEG, "-v", "error", "-i", path,
        "-f", "f32le", "-acodec", "pcm_f32le",
        "-ar", str(SR), "-ac", "2", "pipe:1"
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    data = np.frombuffer(res.stdout, dtype=np.float32)
    return data.reshape(-1, 2).copy()

def mix_clip(master: np.ndarray, clip: np.ndarray, start_s: float, gain: float = 0.5, pan: float = 0.0):
    """Add clip into master buffer at start_s with gain and subtle stereo pan (-1..1)."""
    idx = int(round(start_s * SR))
    if idx < 0 or idx >= len(master):
        return
    end = min(len(master), idx + len(clip))
    length = end - idx
    if length <= 0:
        return
    left_g = gain * math.sqrt(max(0.0, 0.5 * (1.0 - pan))) * math.sqrt(2.0)
    right_g = gain * math.sqrt(max(0.0, 0.5 * (1.0 + pan))) * math.sqrt(2.0)
    master[idx:end, 0] += clip[:length, 0] * left_g
    master[idx:end, 1] += clip[:length, 1] * right_g

def main():
    os.makedirs(WORK_DIR, exist_ok=True)
    music_path = os.path.join(COMP_ASSETS, "music", "happy-beats-business-moves-vol-12-by-ende-dot-app.mp3")
    music_raw = decode_audio(music_path)

    # Extract 60.0s segment
    music = np.zeros((TOTAL_SAMPLES, 2), dtype=np.float32)
    copy_len = min(TOTAL_SAMPLES, len(music_raw))
    music[:copy_len] = music_raw[:copy_len]

    # Compute 30fps per-frame RMS envelope for subtle audio-reactive visuals
    total_frames = int(DURATION * FPS)
    samples_per_frame = SR // FPS
    mono = 0.5 * (music[:, 0] + music[:, 1])
    raw_rms = []
    for f in range(total_frames):
        s0 = f * samples_per_frame
        s1 = min(len(mono), s0 + samples_per_frame)
        chunk = mono[s0:s1]
        rms = float(np.sqrt(np.mean(chunk * chunk))) if len(chunk) else 0.0
        raw_rms.append(rms)

    # Robust normalize to 0..1 with gentle smoothing so visuals breathe calmly (never strobe)
    p95 = float(np.percentile(raw_rms, 95)) or 1.0
    norm = [min(1.0, v / p95) for v in raw_rms]
    smoothed = []
    alpha = 0.28
    prev = norm[0]
    for v in norm:
        prev = alpha * v + (1.0 - alpha) * prev
        smoothed.append(round(prev, 4))

    env_path = os.path.join(COMP_ASSETS, "audio-envelope.json")
    with open(env_path, "w", encoding="utf-8") as fp:
        json.dump({"fps": FPS, "duration": DURATION, "rms": smoothed}, fp)
    print(f"Wrote audio envelope ({len(smoothed)} frames) -> {env_path}")

    # Apply polished music gain envelope: 0.55s fade-in, steady 0.34 bed, gentle dip under typing, smooth 2.8s fade-out
    t = np.arange(TOTAL_SAMPLES, dtype=np.float32) / SR
    env = np.full(TOTAL_SAMPLES, 0.34, dtype=np.float32)

    # Fade in 0.00 -> 0.55s
    fade_in_mask = t < 0.55
    env[fade_in_mask] *= (t[fade_in_mask] / 0.55) ** 0.8

    # Subtle slight lift during dark investor band (45.84 -> 54.01) for authority
    inv_mask = (t >= 45.84) & (t < 54.01)
    env[inv_mask] *= 1.08

    # Smooth exponential-ish fade out 57.20 -> 60.00s
    fade_out_mask = t >= 57.20
    fo_prog = np.clip((t[fade_out_mask] - 57.20) / 2.80, 0.0, 1.0)
    env[fade_out_mask] *= (1.0 - fo_prog) ** 1.6

    master = music * env[:, None]

    # Load selected low-HF-risk SFX
    sfx = {
        "soft1": decode_audio(os.path.join(COMP_ASSETS, "sfx", "impact", "impactSoft_medium_001.ogg")),
        "soft4": decode_audio(os.path.join(COMP_ASSETS, "sfx", "impact", "impactSoft_medium_004.ogg")),
        "bell":  decode_audio(os.path.join(COMP_ASSETS, "sfx", "impact", "impactBell_heavy_000.ogg")),
        "click": decode_audio(os.path.join(COMP_ASSETS, "sfx", "interface", "click_003.ogg")),
        "click2": decode_audio(os.path.join(COMP_ASSETS, "sfx", "ui", "click2.ogg")),
        "drop":  decode_audio(os.path.join(COMP_ASSETS, "sfx", "interface", "drop_001.ogg")),
        "bong":  decode_audio(os.path.join(COMP_ASSETS, "sfx", "interface", "bong_001.ogg")),
        "card":  decode_audio(os.path.join(COMP_ASSETS, "sfx", "casino", "card-slide-1.ogg")),
    }

    # Keyboard keypresses (randomized deterministically for AI Advisor typing)
    kb_dir = os.path.join(COMP_ASSETS, "sfx", "keyboard")
    kb_files = sorted([os.path.join(kb_dir, f) for f in os.listdir(kb_dir) if f.endswith(".wav")])
    kb_clips = [decode_audio(f) for f in kb_files]

    # Beat-aligned SFX cue sheet (gentle, restrained, cohesive polished mix)
    cues = [
        # Scene 1: Pain chips + thesis lock
        (0.54, "drop",   0.26, -0.15),
        (1.08, "drop",   0.26,  0.00),
        (1.62, "drop",   0.26,  0.15),
        (2.70, "soft1",  0.46,  0.00),  # Thesis headline lock

        # Scene 2: Brand reveal + verified stats on strong cue 8.74s
        (5.44, "soft4",  0.40,  0.00),  # Architectural wipe to limestone
        (8.72, "bong",   0.38,  0.00),  # Strong cue: ₹0 / MahaRERA / Match %

        # Scene 3: Interactive 60s Buyer Brief clicks (aligned to cursor clicks)
        (11.44, "card",  0.34,  0.10),  # Brief UI card slides in
        (13.11, "click2", 0.42,  0.15), # Click Baner
        (14.20, "click2", 0.42,  0.15), # Click Wakad
        (15.29, "click2", 0.42,  0.15), # Click 3 BHK
        (16.38, "click2", 0.42,  0.15), # Click ₹1Cr - ₹2Cr
        (17.47, "click2", 0.42,  0.15), # Click 1 to 2 Years
        (18.56, "click",  0.48,  0.10), # Click Build my shortlist
        (18.62, "soft1",  0.32,  0.00),

        # Scene 4: Buyer Dossier & 90% Match payoff
        (20.17, "card",  0.36,  0.10),  # Dossier slides in
        (22.91, "bell",  0.36,  0.00),  # Strong cue: 90% match badge settles
        (23.46, "drop",  0.22,  0.12),  # Bar 1
        (24.56, "drop",  0.22,  0.12),  # Bar 2
        (25.65, "drop",  0.22,  0.12),  # Bar 3
        (26.74, "drop",  0.22,  0.12),  # Bar 4
        (27.83, "drop",  0.22,  0.12),  # Bar 5

        # Scene 5: Compare ledger + Loan engine
        (29.45, "card",  0.34, -0.10),  # Compare table arrives
        (31.63, "card",  0.32,  0.15),  # Cost of ownership card arrives
        (32.72, "bong",  0.34, -0.10),  # Strong cue: Best badges highlight
        (35.99, "bell",  0.30,  0.12),  # Strong cue: Comfortable EMI verdict

        # Scene 6: AI Advisor typing + response + channel partner highlight
        (38.18, "card",  0.30,  0.08),
        (41.45, "drop",  0.30,  0.08),  # AI response starts streaming
        (43.63, "bong",  0.36,  0.00),  # Strong cue: One dedicated channel partner

        # Scene 7: Dark architectural investor band + 3 pillars
        (45.82, "soft1", 0.50,  0.00),  # Strong cue: Dark band cut
        (48.00, "drop",  0.32, -0.20),  # Pillar 01
        (49.09, "drop",  0.32,  0.00),  # Pillar 02
        (50.18, "drop",  0.32,  0.20),  # Pillar 03

        # Scene 8: Outro logo + final bell
        (54.00, "soft4", 0.36,  0.00),  # Clean wipe to limestone
        (56.17, "bell",  0.38,  0.00),  # Dual CTA lock + resonant bell
    ]

    for ts, key, gain, pan in cues:
        mix_clip(master, sfx[key], ts, gain=gain, pan=pan)

    # Subtle realistic typing ticks during AI query (38.75s -> 40.85s, ~18 gentle keystrokes)
    if kb_clips:
        rng = np.random.default_rng(42)
        t_key = 38.78
        idx = 0
        while t_key < 40.82:
            clip = kb_clips[int(rng.integers(0, len(kb_clips)))]
            mix_clip(master, clip, t_key, gain=0.19, pan=0.12)
            t_key += float(rng.uniform(0.085, 0.135))
            idx += 1

    # Soft peak limiter (tanh knee above 0.88) so the mix stays warm and never digitally clips
    peak = float(np.max(np.abs(master)))
    if peak > 0.88:
        master = np.tanh(master / 0.95) * 0.95

    out_wav = os.path.join(WORK_DIR, "soundtrack.wav")
    pcm = np.clip(master * 32767.0, -32768.0, 32767.0).astype(np.int16)
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    print(f"Wrote master soundtrack ({DURATION}s, peak={peak:.3f}) -> {out_wav}")

if __name__ == "__main__":
    main()
