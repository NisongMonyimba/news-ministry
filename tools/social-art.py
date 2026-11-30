"""Deterministic NEWS artwork from approved public publication metadata."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SIZES = {"landscape": (1200, 630), "square": (1080, 1080), "portrait": (1080, 1350), "whatsapp": (1200, 1200), "youtube": (1280, 720), "scripture": (1080, 1080)}
PLUM = "#351c2c"
GOLD = "#d9ad56"
PAPER = "#faf5ea"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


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


def render(record, kind, output):
    width, height = SIZES[kind]
    image = Image.new("RGB", (width, height), PLUM)
    draw = ImageDraw.Draw(image)
    margin = round(width * .07)
    draw.rectangle((margin, round(height*.09), margin+92, round(height*.09)+5), fill=GOLD)
    art_path = record.get("artwork", {}).get("path") or record.get("thumbnail", {}).get("path") or "assets/ministry-logo.webp"
    if not art_path.startswith("assets/") or ".." in Path(art_path).parts:
        raise ValueError(f"Unapproved artwork path: {art_path}")
    source = Image.open(ROOT / art_path).convert("RGB")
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
    output.parent.mkdir(parents=True, exist_ok=True)
    image.save(output, format="PNG", optimize=False)


def main():
    records = [json.loads(path.read_text()) for path in sorted((ROOT/"content/publications").glob("*/publication.json"))]
    records = [p for p in records if p.get("status") == "published" and p.get("approved") is True]
    requested = sys.argv[1] if len(sys.argv) > 1 else None
    if requested and requested not in {p["id"] for p in records}:
        raise SystemExit(f"Approved published resource not found: {requested}")
    for record in records:
        if requested and record["id"] != requested:
            continue
        for kind in SIZES:
            if kind == "scripture" and not record.get("scriptureQuote"):
                continue
            render(record, kind, ROOT/"social-art"/record["id"]/f"{kind}.png")
    print("Generated approved social artwork.")


if __name__ == "__main__":
    main()
