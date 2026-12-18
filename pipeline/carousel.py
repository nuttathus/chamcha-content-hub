#!/usr/bin/env python3
"""Render Chamcha carousel slides in two sizes.

Usage: python3 carousel.py spec.json OUT_DIR
Writes OUT_DIR/igfb/01.jpg.. (1080x1350, Thai+EN+CN) and OUT_DIR/rednote/01.jpg.. (1080x1440, Chinese).

spec.json = {"slides": [
  {"kind": "cover", "img": "/abs/photo.jpg", "pos": "center",
   "th": {"h": "หัวเรื่อง<br>บรรทัดสอง", "en": "...", "cn": "..."},
   "rn": {"h": "中文标题", "en": "..."}},
  {"img": "/abs/photo.jpg", "credit": "",
   "th": {"h": "...", "b": "...", "en": "...", "cn": "..."},
   "rn": {"h": "...", "b": "...<br>...", "en": "..."}},
  {"kind": "info", "img": "/abs/photo.jpg",
   "th": {"h": "เดินทางมาง่าย", "lines": ["📍 ...", "📞 ..."], "en": "...", "cn": "..."},
   "rn": {"h": "怎么去？", "lines": ["📍 ...", "🚕 ..."], "en": "..."}}
]}
Keep Thai body lines short (about 40 characters) and put <br> where a line should break.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(HERE, 'assets', 'fonts')
LOGO = 'file://' + os.path.join(HERE, 'assets', 'logo-white.png')

def fontface():
    s = ''
    for wt in (400, 600, 700):
        for sub, rng in (('thai', 'U+0E01-0E5B,U+200C-200D,U+25CC'), ('latin', 'U+0000-00FF,U+2000-206F,U+2190-21FF')):
            s += f"@font-face{{font-family:P;font-weight:{wt};src:url(file://{F}/prompt-{sub}-{wt}.woff2);unicode-range:{rng}}}\n"
    return s

def css(W, H, PH):
    return fontface() + f"""
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:{W}px;height:{H}px;overflow:hidden;background:#1d3b22}}
body{{font-family:P,'Noto Sans CJK SC','Noto Color Emoji',sans-serif;color:#fff;position:relative}}
.cn,.cn *{{font-family:'Noto Sans CJK SC',P,'Noto Color Emoji',sans-serif}}
.photo{{position:absolute;left:0;top:0;width:{W}px;height:{PH}px;background-size:cover;background-position:center}}
.panel{{position:absolute;left:0;right:0;top:{PH}px;bottom:0;background:#1d3b22;padding:56px 70px 0}}
.panel:before{{content:"";position:absolute;left:0;right:0;top:-120px;height:120px;background:linear-gradient(to bottom,rgba(29,59,34,0),#1d3b22)}}
.logo{{position:absolute;top:44px;left:50px;height:96px;filter:drop-shadow(0 2px 8px rgba(0,0,0,.5))}}
.num{{position:absolute;top:56px;right:50px;font-size:26px;font-weight:600;background:rgba(0,0,0,.35);padding:8px 20px;border-radius:999px}}
.credit{{position:absolute;right:24px;top:{PH-46}px;font-size:20px;opacity:.75}}
.bar{{width:80px;height:6px;border-radius:3px;background:#e8c46a;margin-bottom:28px}}
h1{{font-weight:700;font-size:64px;line-height:1.28}}
.cn h1{{font-weight:900;font-size:80px}}
.b{{margin-top:22px;font-size:36px;line-height:1.55;opacity:.95}}
.cn .b{{font-size:40px}}
.en{{margin-top:20px;font-size:30px;line-height:1.45;opacity:.8;font-family:P}}
.cl{{margin-top:12px;font-size:30px;opacity:.85;font-family:'Noto Sans CJK SC'}}
.cover .photo{{height:{H}px}}
.cover .shade{{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(0,0,0,.35) 0%,rgba(0,0,0,0) 22%,rgba(0,0,0,0) 45%,rgba(16,34,18,.92) 82%)}}
.cover .t{{position:absolute;left:70px;right:70px;bottom:120px}}
.cover h1{{font-size:96px;line-height:1.22}}
.cn.cover h1{{font-size:100px}}
.cover .credit{{top:auto;bottom:24px}}
.li{{font-size:36px;line-height:1.5;margin-top:18px}}
.cn .li{{font-size:38px}}
.swipe{{position:absolute;right:60px;bottom:50px;font-size:28px;opacity:.85}}
"""

def slide_html(i, s, lang, n):
    d = s[lang]
    cls = 'cn' if lang == 'rn' else 'th'
    logo = f'<img class="logo" src="{LOGO}">'
    num = f'<div class="num">{i+1}/{n}</div>'
    credit = f'<div class="credit">{s["credit"]}</div>' if s.get('credit') else ''
    pos = s.get('pos', 'center')
    photo = f'<div class="photo" style="background-image:url(file://{s["img"]});background-position:{pos}"></div>'
    extra_cn = f'<div class="cl">{d["cn"]}</div>' if d.get('cn') else ''
    if s.get('kind') == 'cover':
        swipe = 'ปัดดูต่อ →' if lang == 'th' else '左滑看更多 →'
        return (f'<div class="{cls} cover">{photo}<div class="shade"></div>{logo}{num}<div class="t"><div class="bar"></div>'
                f'<h1>{d["h"]}</h1><div class="en" style="font-size:36px">{d.get("en","")}</div>'
                f'{extra_cn.replace("class=\"cl\"", "class=\"cl\" style=\"font-size:38px\"")}</div><div class="swipe">{swipe}</div>{credit}</div>')
    if s.get('kind') == 'info':
        lines = ''.join(f'<div class="li">{l}</div>' for l in d['lines'])
        photo = photo.replace('style="', 'style="height:620px;')
        return (f'<div class="{cls}">{photo}{logo}{num}<div class="panel" style="top:620px"><div class="bar"></div>'
                f'<h1>{d["h"]}</h1>{lines}<div class="en">{d.get("en","")}</div>{extra_cn}</div></div>')
    return (f'<div class="{cls}">{photo}{logo}{num}{credit}<div class="panel"><div class="bar"></div><h1>{d["h"]}</h1>'
            f'<div class="b">{d.get("b","")}</div><div class="en">{d.get("en","")}</div>{extra_cn}</div></div>')

def render(slides, lang, W, H, PH, folder):
    os.makedirs(folder, exist_ok=True)
    tmp = os.path.join(folder, '_slide.html')
    paths = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        pg = br.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        for i, s in enumerate(slides):
            open(tmp, 'w').write(f'<!doctype html><html><head><meta charset="utf-8"><style>{css(W,H,PH)}</style></head>'
                                 f'<body>{slide_html(i, s, lang, len(slides))}</body></html>')
            pg.goto('file://' + tmp)
            pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(200)
            path = os.path.join(folder, f'{i+1:02d}.jpg')
            pg.screenshot(path=path, type='jpeg', quality=92)
            paths.append(path)
        br.close()
    os.remove(tmp)
    return paths

if __name__ == '__main__':
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    a = render(spec['slides'], 'th', 1080, 1350, 860, os.path.join(out, 'igfb'))
    b = render(spec['slides'], 'rn', 1080, 1440, 940, os.path.join(out, 'rednote'))
    print('\n'.join(a + b))
