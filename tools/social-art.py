"""Deterministic NEWS artwork from approved public publication metadata."""
import json
import io
import re
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SIZES = {"landscape": (1200, 630), "square": (1080, 1080), "portrait": (1080, 1350), "whatsapp": (1200, 1200), "youtube": (1280, 720), "scripture": (1080, 1080)}
PLUM = "#351c2c"
GOLD = "#d9ad56"
PAPER = "#faf5ea"
FONT = str(ROOT / "tools/fonts/DejaVuSerif.ttf")
SANS = str(ROOT / "tools/fonts/DejaVuSans.ttf")


def font(path, size):
    return ImageFont.truetype(path, size)


def lines(draw, text, face, width):
    result, current = [], ""
    for word in text.split():
        candidate = f"{current} {word}".strip()
        if current and draw.textlength(candidate, font=face) > width:
            result.append(current)
            current = word
        else:
            current = candidate
    if current:
        result.append(current)
    return result


def public_asset(path):
    if not isinstance(path, str) or not re.fullmatch(r"assets/[A-Za-z0-9_./-]+", path) or any(part in (".", "..") for part in Path(path).parts):
        raise ValueError(f"Unapproved artwork path: {path}")
    asset_root = ROOT / "assets"
    source = ROOT / path
    if not source.is_file() or not source.resolve().is_relative_to(asset_root.resolve()) or not asset_root.resolve().is_relative_to(ROOT):
        raise ValueError(f"Artwork source outside authorized public assets: {path}")
    return source


def safe_output(record_id, kind):
    if not re.fullmatch(r"(?:message|song|study|video)-\d{3}", record_id) or kind not in SIZES:
        raise ValueError("Invalid artwork destination")
    base = ROOT / "social-art"
    output = base / record_id / f"{kind}.png"
    for path in (base, output.parent, output):
        if path.is_symlink() or (path.exists() and not path.resolve().is_relative_to(ROOT)):
            raise ValueError(f"Artwork destination outside repository: {path}")
    return output


def render(record, kind):
    width, height = SIZES[kind]
    image = Image.new("RGB", (width, height), PLUM)
    draw = ImageDraw.Draw(image)
    margin = round(width * .07)
    draw.rectangle((margin, round(height*.09), margin+92, round(height*.09)+5), fill=GOLD)
    art_path = (record.get("artwork") or {}).get("path") or (record.get("thumbnail") or {}).get("path") or "assets/ministry-logo.webp"
    source = Image.open(public_asset(art_path)).convert("RGB")
    if kind in ("landscape", "youtube"):
        art_size = (round(width*.39), round(height*.76))
        art_x = width - margin - art_size[0]
        art_y = round(height*.12)
        text_width = art_x - 2*margin
    else:
        art_size = (round(width*.60), round(height*.40))
        art_x = (width - art_size[0])//2
        art_y = round(height*.49)
        text_width = width-2*margin
    tile = ImageOps.contain(source, art_size, Image.Resampling.LANCZOS)
    image.paste(tile, (art_x+(art_size[0]-tile.width)//2, art_y+(art_size[1]-tile.height)//2))
    draw.rectangle((art_x-2, art_y-2, art_x+art_size[0]+2, art_y+art_size[1]+2), outline=GOLD, width=2)
    draw.text((margin, round(height*.13)), "NAZARITE EARLY WORLD SYNAGOGUE", font=font(SANS, round(width*.017)), fill=GOLD)
    draw.text((margin, round(height*.20)), record["number"], font=font(SANS, round(width*.023)), fill=PAPER)
    size = round(width*(.044 if kind in ("landscape", "youtube") else .053))
    title = record["scriptureQuote"]["text"] if kind == "scripture" else record["title"]
    while size > 28:
        face = font(FONT, size)
        wrapped = lines(draw, title, face, text_width)
        if len(wrapped)*round(size*1.32) <= (height*.43 if kind in ("landscape", "youtube") else height*.25):
            break
        size -= 2
    y = round(height*.28)
    for line in wrapped:
        draw.text((margin, y), line, font=face, fill=PAPER)
        y += round(size*1.32)
    reference = record["scriptureQuote"]["reference"] if kind == "scripture" else record.get("primaryScripture")
    if reference:
        draw.text((margin, min(y+20, height-110)), reference, font=font(SANS, round(width*.022)), fill=GOLD)
    draw.text((margin, height-round(height*.09)), "NEWS  •  APPROVED PUBLICATION", font=font(SANS, round(width*.018)), fill=PAPER)
    data = io.BytesIO()
    image.save(data, format="PNG", optimize=False)
    return data.getvalue()


def main():
    args = sys.argv[1:]
    check = "--check" in args
    args = [arg for arg in args if arg != "--check"]
    if len(args) > 1:
        raise SystemExit("Usage: social-art.py [--check] [publication-id]")
    requested = args[0] if args else None
    command = ["node", str(ROOT / "tools/artwork-records.mjs")]
    if requested:
        command.append(requested)
    records = json.loads(subprocess.run(command, check=True, capture_output=True, text=True).stdout)
    for record in records:
        for kind in SIZES:
            if kind == "scripture" and not record.get("scriptureQuote"):
                continue
            output = safe_output(record["id"], kind)
            data = render(record, kind)
            if check:
                if not output.is_file() or output.read_bytes() != data:
                    raise ValueError(f"Stale or missing approved artwork: {output.relative_to(ROOT)}")
            else:
                output.parent.mkdir(parents=True, exist_ok=True)
                safe_output(record["id"], kind)
                output.write_bytes(data)
    print("Approved social artwork verified." if check else "Generated approved social artwork.")


if __name__ == "__main__":
    main()
