"""Skriver iOS-appens ikon och startbild till Xcode-projektet.

Capacitor lägger in sin egen blå logotyp när ios/ skapas. Den här ersätter
båda med appens eget motiv, så att det som ligger på hemskärmen och det som
visas medan appen startar hör ihop med resten.

Ikonen är redan ritad av generate-icons.py och kopieras rakt av. Startbilden
ritas här med samma motiv men omvänt: tomatrött tecken mot gräddvitt, för den
täcker hela skärmen och en helröd skärm i en halv sekund är för mycket.

Körs med `python tools/generate-ios-assets.py` efter `npx cap add ios`, och om
ikonen ritas om. Inga beroenden utöver standardbiblioteket. Tar en stund:
motivet ritas pixel för pixel i ren Python.
"""
import importlib.util
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "src" / "assets" / "icons"
XCASSETS = ROOT / "ios" / "App" / "App" / "Assets.xcassets"

# Startbilden är kvadratisk och 2732 px, måttet Capacitor och Xcode räknar med:
# storyboarden skalar den med aspectFill, så den täcker varje skärmstorlek.
SPLASH = 2732

# Hur stor del av bredden motivet tar. iPhone beskär sidorna av den kvadratiska
# bilden, så tecknet måste hålla sig väl inom mitten för att inte klippas.
MOTIF_FRACTION = 0.22


def load_icons():
    """generate-icons.py har bindestreck i namnet och går inte att importera
    på vanligt sätt, men motivet bor där och ska inte ritas två gånger."""
    path = Path(__file__).resolve().parent / "generate-icons.py"
    spec = importlib.util.spec_from_file_location("generate_icons", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


icons = load_icons()


def render_motif(size):
    """Motivets rader, tomat mot gräddvitt — tvärtom mot ikonens platta."""
    step = 1.0 / (size * icons.SAMPLES)
    count = icons.SAMPLES * icons.SAMPLES
    rows = []

    for py in range(size):
        row = bytearray()
        for px in range(size):
            red = green = blue = 0
            for sy in range(icons.SAMPLES):
                for sx in range(icons.SAMPLES):
                    x = (px * icons.SAMPLES + sx + 0.5) * step
                    y = (py * icons.SAMPLES + sy + 0.5) * step
                    color = icons.TOMATO if icons.in_percent(x, y) else icons.CREAM
                    red += color[0]
                    green += color[1]
                    blue += color[2]
            row += bytes((red // count, green // count, blue // count))
        rows.append(bytes(row))

    return rows


def render_splash():
    motif_size = int(SPLASH * MOTIF_FRACTION) // 2 * 2
    motif = render_motif(motif_size)
    margin = (SPLASH - motif_size) // 2

    blank = bytes(icons.CREAM) * SPLASH
    left = bytes(icons.CREAM) * margin
    right = bytes(icons.CREAM) * (SPLASH - margin - motif_size)

    pixels = bytearray()
    for y in range(SPLASH):
        pixels.append(0)  # filtertyp None, samma som ikonerna
        if margin <= y < margin + motif_size:
            pixels += left + motif[y - margin] + right
        else:
            pixels += blank

    return bytes(pixels)


def main():
    appicon = XCASSETS / "AppIcon.appiconset" / "AppIcon-512@2x.png"
    if not appicon.parent.exists():
        raise SystemExit(f"{appicon.parent} saknas — kör `npx cap add ios` först")

    shutil.copyfile(ICONS / "icon-1024.png", appicon)
    print(f"{appicon.name}: {appicon.stat().st_size} byte")

    print(f"ritar startbilden, {SPLASH}×{SPLASH} px ...")
    pixels = render_splash()

    # Samma bild i alla tre skalorna. Bilden är redan så stor att 2x och 3x
    # inte skulle ge mer, och Xcode vill ha en fil per plats i katalogen.
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        target = XCASSETS / "Splash.imageset" / name
        icons.write_png(target, SPLASH, pixels)
        print(f"{target.name}: {target.stat().st_size} byte")


if __name__ == "__main__":
    main()
