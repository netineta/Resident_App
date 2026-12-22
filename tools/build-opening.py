"""Builds img/opening.svg and img/opening-night.svg (the opening animation) from img/banner-night.svg.
Same artwork as the app icon: the sun (or full moon) rises behind the hills and the clouds drift in."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
L = [''] + (root / 'img/banner-night.svg').read_text().split('\n')
G = '<g transform="translate(740) scale(.33333)">'
CSS = '''
.rise{animation:rise 1.5s cubic-bezier(.22,.8,.3,1) both}@keyframes rise{from{transform:translateY(290px)}to{transform:none}}
.dawn{animation:dawn 1.6s ease-out both}@keyframes dawn{from{opacity:1}to{opacity:0}}
.rays{animation:show 1s .9s ease-out both}@keyframes show{from{opacity:0}to{opacity:1}}
.spin{transform-origin:1016px 116px;animation:spin 40s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.cl{animation:cl 1.7s cubic-bezier(.22,.8,.3,1) both}@keyframes cl{from{transform:translateX(-170px);opacity:0}to{transform:none;opacity:1}}
.cr{animation:cr 1.7s cubic-bezier(.22,.8,.3,1) both}@keyframes cr{from{transform:translateX(150px);opacity:0}to{transform:none;opacity:1}}
.sway{animation:sway 4s 1.7s ease-in-out infinite alternate}@keyframes sway{to{transform:translateX(14px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.dawn{opacity:0}}
'''
def build(night):
    css = L[2].replace('<style>', '').replace('</style>', '') if night else ''
    cloud = lambda cls, body: f'<g class="{cls}"><g class="sway">{G}{body}</g></g></g>'
    if night:
        sky = L[23] + '<g class="rays">' + L[24] + '</g>' + L[25]
        orb = G + ''.join(L[27:30]) + '</g>'
        rays = dawn = ''
    else:
        sky = L[23]
        dawn = '<rect class="dawn" width="1200" height="444" fill="url(#dawn)"/>'
        beams = ''.join(f'<path d="M1016 116L{1016-24} -240H{1016+24}Z" transform="rotate({a} 1016 116)"/>' for a in range(0, 360, 30))
        rays = f'<g class="rays"><g class="spin" fill="url(#ray)">{beams}</g></g>'
        orb = ('<circle cx="1016" cy="116" r="110.7" fill="#FBAE2B"/><circle cx="1022" cy="122" r="96" fill="url(#moon)"/>')
    body = (sky + dawn + rays + f'<g class="rise">{orb}</g>' + cloud('cl', L[30]) + ''.join(L[32:43])
            + cloud('cr', L[44]) + G + ''.join(L[45:61]).replace('</svg>', ''))
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="756 0 444 444" width="444" height="444">'
           f'<style>{css}{CSS}</style>' + ''.join(L[3:23]) + body + '</svg>')
    if night: return svg
    # Day palette
    def grad(i, *cols):
        nonlocal svg
        it = iter(cols)
        svg = re.sub(rf'(<(?:linear|radial)Gradient id="{i}".*?</)', lambda m: re.sub(r'stop-color="#\w+"', lambda _: f'stop-color="{next(it)}"', m[1]), svg, count=1)
    grad('sky', '#BFE2FB', '#D3ECFD', '#E6F5FE'); grad('moon', '#FFD04A', '#FDB92F')
    grad('cl', '#FFFFFF', '#F1F9FF'); grad('cr', '#FFFFFF', '#FFFFFF', '#EAF6E4')
    grad('w1', '#BFE0F8', '#AED6F4')
    grad('h1', '#BFE3EE', '#CBE58A', '#C3DC4F', '#CFE07A'); grad('h2', '#9FD6CF', '#A5D08C')
    grad('h3', '#D3E36F', '#B9D552'); grad('h4', '#B9D94E', '#A9D27C'); grad('h5', '#93D0C4', '#7FC3C9')
    grad('tw', '#2FAEEB', '#1E8FD6'); grad('dm', '#7FB2DF', '#5F9BD2'); grad('wl', '#7DBBEC', '#62A8E2')
    grad('gr', '#A9D8EE', '#8CC6EC', '#6DB1E6'); grad('wn', '#A9D6F6', '#8CC4EE'); grad('wg', '#FFFFFF', '#FFFFFF')
    for a, b in {'#4C8A8C': '#A7D9C4', '#3B7A74': '#CDE07A', '#3A64A4': '#8CC6F0', '#173F7C': '#2B79BC', '#2B5A9C': '#4C97D3',
                 '#FFD27A': '#8AD3F7', '#6CA3DF': '#7CCBF5', '#86AEE6': '#A9D6F6', '#8FB2E2': '#B9D8F2', '#173B73': '#2E76B5',
                 '#2A4F8C': '#3F80BD', '#86A9DC': '#D5ECFB', '#A9C8F2': '#CDE9FB', '#BCD6FA': '#DDF1FE', '#C3D9FA': '#DDF1FE'}.items():
        svg = svg.replace(a, b)
    extra = ('<linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#FFD3DC"/><stop offset=".6" stop-color="#FFE9CC"/><stop offset="1" stop-color="#FFF3DD"/></linearGradient>'
             '<radialGradient id="ray" gradientUnits="userSpaceOnUse" cx="1016" cy="116" r="300"><stop offset=".36" stop-color="#FFE9A8" stop-opacity=".55"/><stop offset="1" stop-color="#FFF6D8" stop-opacity="0"/></radialGradient>')
    return svg.replace('</defs>', extra + '</defs>')
for name, night in (('opening', False), ('opening-night', True)):
    out = root / f'img/{name}.svg'; out.write_text(build(night)); print(out.name, out.stat().st_size)
