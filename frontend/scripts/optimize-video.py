"""
Make a web-ready copy of the hero film.

    media-originals/video/hero-film-wide.mp4    →   src/assets/video/hero-film-wide.mp4
    media-originals/video/hero-film-phone.mp4   →   src/assets/video/hero-film-phone.mp4

- Cuts the sound (the film plays silently behind the title)
- Scales to at most 1440 px wide (computers) or 960 px (names ending in -phone)
- Squeezes 39 seconds to roughly 8 MB, or 4 MB for phones
- Puts a key picture at every 3 seconds, so going to the next place is instant

Run from the frontend folder:   pnpm video
Requires ffmpeg:  pip install imageio-ffmpeg   or   https://ffmpeg.org/download.html
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "media-originals" / "video"
OUT_DIR = ROOT / "src" / "assets" / "video"
MAX_MB = 9


def find_ffmpeg() -> str | None:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return None


def run(command: list[str]) -> None:
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0:
        print(result.stderr.strip()[-800:])
        sys.exit(f"ffmpeg failed: {' '.join(command[:3])} ...")


def main() -> None:
    ffmpeg = find_ffmpeg()
    if ffmpeg is None:
        sys.exit(
            "ffmpeg is not installed.\n"
            "  Windows:  winget install Gyan.FFmpeg\n"
            "  macOS:    brew install ffmpeg\n"
            "Then run this again."
        )

    originals = sorted(p for p in SRC_DIR.glob("*") if p.suffix.lower() in {".mp4", ".mov", ".m4v", ".webm"})
    if not originals:
        sys.exit(f"No films found in {SRC_DIR.relative_to(ROOT)}. Put the film there as hero-film-wide.mp4 and hero-film-phone.mp4")

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for source in originals:
        name = source.stem.lower().replace(" ", "-")
        video_out = OUT_DIR / f"{name}.mp4"
        width = 960 if name.endswith("-phone") else 1440

        print(f"  {source.name} -> {video_out.relative_to(ROOT)}")
        run([
            ffmpeg, "-y", "-i", str(source),
            "-an",                          # no sound
            "-vf", f"scale='min({width},iw)':-2,fps=25",
            "-c:v", "libx264", "-profile:v", "high", "-crf", "31", "-preset", "slow", "-pix_fmt", "yuv420p",
            "-force_key_frames", "expr:gte(t,n_forced*3)",
            "-movflags", "+faststart",      # starts playing before it finishes loading
            str(video_out),
        ])

        size_mb = video_out.stat().st_size / 1_000_000
        note = "  (too heavy: shorten the film or lower the quality)" if size_mb > MAX_MB else ""
        print(f"    {size_mb:.1f} MB{note}")

    print("\nNext: check `shots` in src/assets/videos.ts, then pnpm web:prebuild.")


if __name__ == "__main__":
    main()
