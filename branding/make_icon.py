# Crane Day's icon: a yellow tower crane's hook lowering a floor onto a brick tower, on sky blue.
import cairosvg

BG = "#4FA9E3"

def floor(x, y, w, h, wall="#B4553F", s=1.0):
    g = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{6 * s}" fill="{wall}"/>',
         f'<rect x="{x}" y="{y + h - 10 * s}" width="{w}" height="{10 * s}" fill="#F3E6D3"/>']
    for i in range(4):
        cx = x + w * (i + 0.5) / 4
        g.append(f'<rect x="{cx - 18 * s}" y="{y + 14 * s}" width="{36 * s}" height="{h - 34 * s}" rx="{3 * s}" fill="#F3E6D3"/>')
        g.append(f'<rect x="{cx - 13 * s}" y="{y + 19 * s}" width="{26 * s}" height="{h - 44 * s}" fill="#5D7FA3"/>')
    return "".join(g)

def art(scale=1.0, mono=False, sky=True):
    s = scale
    X = lambda v: 512 + (v - 512) * s
    p = []
    if sky and not mono:
        p.append('<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3E9BE6"/><stop offset="1" stop-color="#BFE3F7"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#g)"/>')
    yel = "#ffffff" if mono else "#F5B722"
    # jib across the top and the cable
    p.append(f'<rect x="{X(90)}" y="{X(150)}" width="{844 * s}" height="{46 * s}" rx="{10 * s}" fill="{yel}"/>')
    if not mono:
        for i in range(12):
            x = X(110 + i * 68)
            p.append(f'<path d="M{x} {X(156)} l{34 * s} {34 * s} l{34 * s} {-34 * s}" stroke="#C98E10" stroke-width="{6 * s}" fill="none"/>')
    p.append(f'<rect x="{X(560)}" y="{X(190)}" width="{70 * s}" height="{34 * s}" rx="{6 * s}" fill="{"#fff" if mono else "#3B3F46"}"/>')
    p.append(f'<line x1="{X(595)}" y1="{X(224)}" x2="{X(560)}" y2="{X(420)}" stroke="{"#fff" if mono else "#2A2A2A"}" stroke-width="{8 * s}"/>')
    if mono:
        p.append(f'<rect x="{X(400)}" y="{X(430)}" width="{320 * s}" height="{110 * s}" rx="{14 * s}" fill="#fff"/>')
        for i in range(4):
            p.append(f'<rect x="{X(300)}" y="{X(600 + i * 100)}" width="{340 * s}" height="{86 * s}" rx="{12 * s}" fill="#fff"/>')
        return "".join(p)
    # the hanging floor, tilted a little
    p.append(f'<g transform="rotate(-7 {X(560)} {X(480)})">{floor(X(400), X(430), 320 * s, 110 * s, "#F4C7CF", s)}</g>')
    # the tower below
    for i in range(4):
        p.append(floor(X(300), X(600 + i * 104), 340 * s, 104 * s, s=s))
    return "".join(p)

def svg(body, bg=None):
    b = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{b}{body}</svg>'

files = {"icon.svg": svg(art(1.0), BG), "icon-fg.svg": svg(art(0.66, sky=False)), "icon-bg.svg": svg('<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3E9BE6"/><stop offset="1" stop-color="#BFE3F7"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#g)"/>'), "icon-mono.svg": svg(art(0.66, mono=True, sky=False))}
for name, content in files.items():
    open(name, "w").write(content)
    cairosvg.svg2png(bytestring=content.encode(), write_to=name.replace(".svg", ".png"), output_width=1024, output_height=1024)
cairosvg.svg2png(bytestring=files["icon.svg"].encode(), write_to="play-icon-512.png", output_width=512, output_height=512)
print("ok")
