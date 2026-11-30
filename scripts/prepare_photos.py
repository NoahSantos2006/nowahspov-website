from pathlib import Path
from PIL import Image, ImageOps
import json
import sys

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root / "assets/photos"
out = root / "assets/optimized"
out.mkdir(parents=True, exist_ok=True)
# Descriptions identify visible content, without inventing people, places, or dates.
rows = """20040101_070000000_iOS 19|places|An amusement park beneath a soft pink sky
DSC00181|places|An illuminated gas station at night
DSC00440|people|A group looking across a snowy mountain lake
DSC00504|people|A person crossing a snow-covered mountain landscape
DSC00608|places|Golden evening light over an open coastal field
DSC00619|places|Dark tree trunks in a shaded forest
DSC00625|people|A person standing beside a fallen forest tree
DSC00632-Enhanced-NR|places|Sunlight reaching a wooded landscape
DSC00642|places|A tree-framed beach glowing in warm sunlight
DSC00647|places|Waves rolling toward a rocky coastline at sunset
DSC00677|people|Friends sitting on rocks beside the sea
DSC00797-Enhanced-NR|places|An illuminated walkway through trees at night
DSC00867|places|A brightly lit display on a nighttime street
DSC00903|places|Colorful amusement park flags against a blue sky
DSC00905|places|An amusement park scene beneath a turquoise sky
DSC00908|places|Amusement rides rising into a bright sky
DSC00916|places|A colorful food stand lit up at night
DSC00941|places|A glowing amusement park building beneath a purple sky
DSC00957|places|String lights and colorful decorations at night
DSC01131|people|Small figures silhouetted beneath a deep blue evening sky
DSC01132|places|A distant tower in golden sunset light
DSC01144-Enhanced-NR|places|City lights spreading beneath a colorful twilight sky
DSC01283|people|A backpacker pausing on a shaded forest trail
DSC01303|people|A person sitting on a fallen tree in a redwood forest
DSC01308|people|Friends perched on a fallen tree among redwoods
DSC01348|places|Misty light filtering through a dense forest
DSC01356|people|A person climbing wooden steps through a forest
DSC01369|people|A small figure beneath twisting misty trees
DSC01394|people|A backpacker walking through a foggy landscape
DSC01420|people|A person walking through sunlit forest mist
DSC01428|people|Figures silhouetted beneath arching tree branches
DSC01450|places|Warm sunset light shining through roadside trees
DSC01455|places|A narrow band of sunset glowing above the ocean
DSC01669|places|A train approaching through a wooded railway
DSC01671-Enhanced-NR|people|A passenger looking through a red train window
DSC01695|places|A baseball field surrounded by spectators
DSC01717|places|Crowds and colored lights at a baseball stadium
DSC01735|people|Two spectators watching a baseball game
DSC01742|places|A brightly lit baseball field after dark
DSC01766-Enhanced-NR|places|An illuminated restaurant on a dark street
DSC01766|places|Diners framed by glowing restaurant windows
DSC01780|people|People silhouetted against a peach evening sky
DSC01789|people|Silhouettes beside golden sunset water
DSC01790|people|People standing beside shimmering evening water
DSC01792|people|Two silhouettes against a glowing orange sunset
DSC02087-Enhanced-NR|people|A person standing beneath a forest streetlight
DSC02180|places|A warmly lit garden building after dark
DSC02423|places|A narrow path between tall forest trees
DSC02424|places|A quiet footbridge surrounded by autumn leaves
DSC02435|places|A sunlit bench beside a woodland trail
DSC02443|places|A small wooden bridge in a green garden
DSC02546|places|A coastal view framed by tropical plants
DSC02549|people|Two people looking toward the ocean
DSC02578|in-between|Fish moving through dark water and refracted light
DSC02888|in-between|An ocean view framed by a shaded interior
DSC03170|people|People gathered among carved figures outdoors
DSC03512|in-between|A colorful subject blurred into motion against darkness
DSC03889|people|Hands and feet gathered around a tabletop game
DSC04282|people|A person exploring a rocky shoreline
DSC04313|places|Clouds above a rugged coastal inlet
DSC04469|places|An orange-toned building and a quiet street
DSC04506|places|A pale tower rising above a waterfront
DSC04509|places|A ship moored across bright blue water
DSC04510|places|A harbor beneath a pale blue sky
DSC04515|places|A formal garden bordered by rows of green trees
DSC04547|places|A wooden church beneath a bright mountain sky
DSC04565|places|A calm lake and distant mountains
DSC04566|places|Waterside cabins beneath green mountain slopes
DSC04594|people|A person standing beside a lakeside dock
DSC04642|in-between|Bright sunlight sparkling across water
DSC04656|places|A mountain lake framed by sunlit grass
DSC04685|people|A small figure overlooking a broad valley
P1010002|people|A person looking out over a city at sunset
P1010014|people|A figure blurred in motion indoors
P1010015|places|Railway tracks vanishing through a forest tunnel
P1010016|people|A person walking beneath a lone streetlight at night
P1010023|people|A small figure in a field beside dark trees
P1010035|people|A silhouette beneath a vivid orange sunset"""
metadata = {}
for row in rows.splitlines():
    stem, category, alt = row.split("|")
    metadata[stem] = (category, alt)
reference_metadata = {
    "twilight-20040101_070000000_iOS 19": (
        "places",
        "An amusement park beneath a dreamy pink evening sky",
    ),
    "twilight-DSC00679": (
        "people",
        "Friends sitting on coastal rocks under a pink sunset",
    ),
    "twilight-DSC00686": (
        "people",
        "A small figure on a rocky coastline below a peach sky",
    ),
    "twilight-DSC00726": (
        "people",
        "A silhouette looking toward a rose-colored ocean sunset",
    ),
    "twilight-DSC00892": (
        "places",
        "A beach volleyball net beneath a peach and violet sunset",
    ),
    "twilight-DSC01131": ("people", "A group silhouetted against a violet evening sky"),
    "twilight-DSC01455": (
        "places",
        "Violet ocean waves beneath a glowing pink horizon",
    ),
    "twilight-DSC01792": (
        "people",
        "Three friends silhouetted against a pink-orange sunset",
    ),
    "twilight-DSC04282": (
        "people",
        "A person exploring a rocky shoreline under peach clouds",
    ),
    "twilight-P1010014": (
        "places",
        "An outdoor cafe glowing with violet evening light",
    ),
    "twilight-P1010028": ("places", "A quiet pond framed by softly colored woodland"),
}
metadata.update(reference_metadata)
priority = [
    "DSC00642",
    "DSC01348",
    "DSC00181",
    "DSC01792",
    "DSC00941",
    "DSC00677",
    "DSC01420",
    "DSC04642",
    "DSC00905",
    "DSC01669",
    "DSC02424",
    "P1010015",
    "DSC01455",
    "DSC01144-Enhanced-NR",
    "DSC03512",
    "DSC02549",
]
supported = {".jpg", ".jpeg", ".png", ".webp", ".avif"}
priority = list(reference_metadata) + priority
files = sorted(
    (p for p in source.iterdir() if p.is_file() and p.suffix.lower() in supported),
    key=lambda p: (priority.index(p.stem) if p.stem in priority else 999, p.name),
)
if len({p.stem.casefold() for p in files}) != len(files):
    raise ValueError("Photo filenames must have unique names before the extension")
manifest = root / "assets/gallery.js"
previous = {}
if manifest.exists():
    previous = {
        p["filename"]: p
        for p in json.loads(
            manifest.read_text(encoding="utf-8").split(" = ", 1)[1].rstrip(";\n")
        )
    }
items = []
total = 0
for p in files:
    variants = [
        (label, size, quality, out / f"{p.stem}-{label}.webp")
        for label, size, quality in [
            ("thumb", 640, 78),
            ("gallery", 1280, 83),
            ("full", 2200, 88),
        ]
    ]
    needs_export = any(
        not dest.exists() or dest.stat().st_mtime < p.stat().st_mtime
        for _, _, _, dest in variants
    )
    old = previous.get(p.name)
    if needs_export or not old:
        with Image.open(p) as original:
            im = ImageOps.exif_transpose(original).convert("RGB")
            width, height = im.size
            for label, size, quality, dest in variants:
                if not dest.exists() or dest.stat().st_mtime < p.stat().st_mtime:
                    export = im.copy()
                    export.thumbnail((size, size), Image.Resampling.LANCZOS)
                    export.save(dest, "WEBP", quality=quality, method=4, exif=b"")
    else:
        width, height = old["width"], old["height"]
    total += sum(dest.stat().st_size for _, _, _, dest in variants)
    category, alt = metadata.get(
        p.stem, ("in-between", "A photograph from the nowahspov collection")
    )
    base = f"assets/optimized/{p.stem}"
    items.append(
        dict(
            id=p.stem,
            filename=p.name,
            category=category,
            alt=alt,
            title=p.stem,
            src=f"{base}-gallery.webp",
            thumb=f"{base}-thumb.webp",
            full=f"{base}-full.webp",
            width=width,
            height=height,
        )
    )
expected = {Path(item[key]).name for item in items for key in ["thumb", "src", "full"]}
removed = 0
for generated in out.glob("*.webp"):
    if generated.name not in expected:
        if generated.resolve().parent != out.resolve():
            raise ValueError("Refusing to remove files outside optimized media")
        generated.unlink()
        removed += 1
manifest.write_text(
    "window.NOWAHSPOV_PHOTOS = "
    + json.dumps(items, ensure_ascii=False, indent=2)
    + ";\n",
    encoding="utf-8",
)
print(
    f"{len(items)} photographs synced; {removed} unused exports removed; {total/1024/1024:.1f} MB. Originals unchanged."
)
