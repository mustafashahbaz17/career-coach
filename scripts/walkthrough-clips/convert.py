# Turns the raw recordings from record.py into the site's clips: public/media/<name>.mp4 + <name>.jpg poster.
# Trims each recording to when its page was ready (timings.json), H.264, no sound, 1280x800, fast start.
import glob, json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "media")
for name, t in json.load(open(os.path.join(HERE, "timings.json"))).items():
    src = sorted(glob.glob(os.path.join(HERE, "raw", name, "*.webm")), key=os.path.getmtime)[-1]
    start = max(0, t["start"] - 0.1); dur = t["end"] - start - 0.2
    mp4, jpg = os.path.join(OUT, f"{name}.mp4"), os.path.join(OUT, f"{name}.jpg")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-i", src, "-t", str(dur), "-an", "-c:v", "libx264", "-preset", "veryfast",
                    "-crf", "30", "-pix_fmt", "yuv420p", "-vf", "scale=1280:800:flags=lanczos,fps=30", "-movflags", "+faststart", mp4], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1.2", "-i", mp4, "-frames:v", "1", "-q:v", "4", jpg], check=True)
    print(f"{name}: {dur:.1f}s, {os.path.getsize(mp4) // 1024} KB")
