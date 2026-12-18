#!/usr/bin/env python3
"""Build a HyperFrames project for a Chamcha vertical reel and render it.

Usage:
  python3 hf_build.py spec.json out.mp4

spec.json:
{
  "lang": "th" | "cn",                # th = Thai headline + EN + CN lines, cn = Chinese headline + EN
  "scenes": [                           # in order; each is a video clip or a photo
    {"src": "/abs/clip.mp4", "kind": "video", "start": 0, "dur": 6.0,
     "th": "...", "en": "...", "cn": "..."},
    {"src": "/abs/photo.jpg", "kind": "image", "dur": 3.0, "th": "...", "en": "...", "cn": "..."}
  ],
  "end": {"th": "...", "en": "...", "cn": "..."}   # optional end card text
}
Video scenes fill the frame (object-fit: cover). Photos sit full-width over a blurred copy
of themselves with a slow push-in, so landscape photos are never cropped hard.
"""
import json, os, shutil, subprocess, sys, html

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, 'assets')
XF = 0.4      # crossfade between scenes (s)
END_DUR = 3.4

def esc(s):
    return html.escape(s or '').replace('&lt;br&gt;', '<br>')

def build(spec, proj):
    if os.path.exists(proj):
        shutil.rmtree(proj)
    os.makedirs(os.path.join(proj, 'assets'))
    for f in ('gsap.min.js', 'logo-white.png'):
        shutil.copy(os.path.join(ASSETS, f), os.path.join(proj, 'assets', f))
    shutil.copytree(os.path.join(ASSETS, 'fonts'), os.path.join(proj, 'assets', 'fonts'))
    lang = spec.get('lang', 'th')
    scenes = spec['scenes']
    t = 0.0
    parts, tweens = [], []
    for i, s in enumerate(scenes):
        ext = os.path.splitext(s['src'])[1].lower()
        name = f'm{i}{ext}'
        shutil.copy(s['src'], os.path.join(proj, 'assets', name))
        dur = float(s['dur'])
        start = round(t, 3)
        sid = f's{i}'
        if s['kind'] == 'video':
            media = (f'<video id="{sid}v" class="full" src="assets/{name}" muted playsinline '
                     f'data-start="{start}" data-duration="{dur}" data-media-start="{s.get("start", 0)}"></video>')
        else:
            media = (f'<img class="blurbg" src="assets/{name}" alt="">'
                     f'<div class="photo"><img id="{sid}p" src="assets/{name}" alt=""></div>')
        if lang == 'th':
            txt = (f'<div class="h">{esc(s.get("th"))}</div><div class="sub">{esc(s.get("en"))}</div>'
                   f'<div class="sub cnl">{esc(s.get("cn"))}</div>')
        else:
            txt = f'<div class="h cnh">{esc(s.get("cn"))}</div><div class="sub">{esc(s.get("en"))}</div>'
        parts.append(
            f'<section id="{sid}" class="clip scene" data-start="{start}" data-duration="{dur}">{media}'
            f'<div class="shade"></div><div id="{sid}t" class="txt"><div class="bar"></div>{txt}</div></section>')
        tweens.append(f'tl.fromTo("#{sid}", {{opacity: {0 if i else 1}}}, {{opacity: 1, duration: {XF if i else 0.01}, ease: "none"}}, {start});')
        tweens.append(f'tl.fromTo("#{sid}t", {{opacity: 0, y: 24}}, {{opacity: 1, y: 0, duration: 0.5, ease: "power2.out"}}, {start + 0.25});')
        tweens.append(f'tl.to("#{sid}t", {{opacity: 0, duration: 0.3, ease: "none"}}, {start + dur - 0.35});')
        if s['kind'] == 'image':
            a, b = (1.0, 1.08) if i % 2 == 0 else (1.08, 1.0)
            tweens.append(f'tl.fromTo("#{sid}p", {{scale: {a}}}, {{scale: {b}, duration: {dur}, ease: "none"}}, {start});')
        t += dur - XF
    end = spec.get('end')
    total = t + XF
    if end:
        start = round(t, 3)
        if lang == 'th':
            et = (f'<div class="h">{esc(end.get("th"))}</div><div class="sub">{esc(end.get("en"))}</div>'
                  f'<div class="sub cnl">{esc(end.get("cn"))}</div>'
                  '<div class="pin">ข้างทางเข้าวัดพระธาตุดอยคำ · ไม่ถึง 20 นาทีจากนิมมาน</div>'
                  '<div class="contact">FB @chamchadoikham · IG @chamcha_doikham<br>โทร 083 473 9494</div>')
        else:
            et = (f'<div class="h cnh">{esc(end.get("cn"))}</div><div class="sub">{esc(end.get("en"))}</div>'
                  '<div class="pin cnl">清迈金山寺入口旁 · 离宁曼路和机场不到20分钟</div>'
                  '<div class="contact">Chamcha @ Doi Kham｜ฉำฉา ดอยคำ<br>☎ 083 473 9494</div>')
        parts.append(f'<section id="end" class="clip scene endc" data-start="{start}" data-duration="{END_DUR}">'
                     f'<div id="endt" class="endt"><img src="assets/logo-white.png" alt="">{et}</div></section>')
        tweens.append(f'tl.fromTo("#end", {{opacity: 0}}, {{opacity: 1, duration: {XF}, ease: "none"}}, {start});')
        tweens.append(f'tl.fromTo("#endt", {{opacity: 0, y: 20}}, {{opacity: 1, y: 0, duration: 0.6, ease: "power2.out"}}, {start + 0.2});')
        total = t + END_DUR
    total = round(total, 3)
    brand_sub = 'ฉำฉา ดอยคำ · เชียงใหม่' if lang == 'th' else '<span class="cnl">清迈 · 金山寺旁</span>'
    doc = f'''<!doctype html>
<html lang="th" data-resolution="portrait">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920">
<script src="assets/gsap.min.js"></script>
<style>
@font-face{{font-family:P;font-weight:400;src:url(assets/fonts/prompt-thai-400.woff2);unicode-range:U+0E01-0E5B,U+200C-200D,U+25CC}}
@font-face{{font-family:P;font-weight:600;src:url(assets/fonts/prompt-thai-600.woff2);unicode-range:U+0E01-0E5B,U+200C-200D,U+25CC}}
@font-face{{font-family:P;font-weight:700;src:url(assets/fonts/prompt-thai-700.woff2);unicode-range:U+0E01-0E5B,U+200C-200D,U+25CC}}
@font-face{{font-family:P;font-weight:400;src:url(assets/fonts/prompt-latin-400.woff2);unicode-range:U+0000-00FF,U+2000-206F}}
@font-face{{font-family:P;font-weight:600;src:url(assets/fonts/prompt-latin-600.woff2);unicode-range:U+0000-00FF,U+2000-206F}}
@font-face{{font-family:P;font-weight:700;src:url(assets/fonts/prompt-latin-700.woff2);unicode-range:U+0000-00FF,U+2000-206F}}
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:1080px;height:1920px;overflow:hidden;background:#13241a}}
#root{{position:relative;width:1080px;height:1920px;font-family:P,'Noto Sans CJK SC',sans-serif;color:#fff}}
.scene{{position:absolute;inset:0;overflow:hidden;background:#13241a}}
.full{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}}
.blurbg{{position:absolute;inset:-60px;width:calc(100% + 120px);height:calc(100% + 120px);object-fit:cover;filter:blur(38px) brightness(.45)}}
.photo{{position:absolute;left:0;right:0;top:420px;height:900px;overflow:hidden;display:flex;align-items:center;justify-content:center}}
.photo img{{width:100%;height:100%;object-fit:cover}}
.shade{{position:absolute;inset:0;background:linear-gradient(rgba(8,18,10,.55),rgba(8,18,10,0) 22%,rgba(8,18,10,0) 55%,rgba(8,18,10,.82) 80%)}}
.brand{{position:absolute;z-index:5;top:200px;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:22px}}
.brand img{{height:118px}}
.brand .bt{{font-weight:600;font-size:40px;letter-spacing:.06em;line-height:1.15;text-shadow:0 2px 12px rgba(0,0,0,.5)}}
.brand .bt small{{display:block;font-weight:400;font-size:28px;opacity:.9}}
.txt{{position:absolute;left:70px;right:70px;top:1360px;text-align:center;text-shadow:0 3px 18px rgba(0,0,0,.6)}}
.bar{{display:inline-block;width:90px;height:6px;border-radius:3px;background:#e8c46a;margin-bottom:26px}}
.h{{font-weight:700;font-size:72px;line-height:1.3}}
.cnh{{font-family:'Noto Sans CJK SC';font-weight:900;font-size:82px}}
.sub{{margin-top:16px;font-size:40px;line-height:1.35}}
.cnl{{font-family:'Noto Sans CJK SC';font-weight:500}}
.endc{{background:radial-gradient(circle at 50% 40%,#2c4f31,#13241a 70%)}}
.endt{{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 70px}}
.endt img{{width:320px;margin-bottom:56px}}
.endt .h{{font-size:64px}}
.endt .cnh{{font-size:72px}}
.pin{{margin-top:26px;font-size:34px;opacity:.9}}
.contact{{margin-top:60px;font-size:34px;font-weight:600;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.35);padding:22px 36px;border-radius:999px;line-height:1.4}}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{total}" data-width="1080" data-height="1920">
{''.join(parts)}
<div class="brand" id="brand"><img src="assets/logo-white.png" alt=""><div class="bt">CHAMCHA @ DOI KHAM<small>{brand_sub}</small></div></div>
</div>
<script>
window.__timelines = window.__timelines || {{}};
const tl = gsap.timeline({{ paused: true }});
{chr(10).join(tweens)}
tl.to("#brand", {{opacity: 0, duration: {XF}, ease: "none"}}, {round(t, 3) if end else total});
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>'''
    open(os.path.join(proj, 'index.html'), 'w').write(doc)
    open(os.path.join(proj, 'meta.json'), 'w').write('{"id":"chamcha-reel","name":"Chamcha reel"}')
    return total

def render(proj, out):
    hf = os.environ.get('HF_BIN', 'npx hyperframes')
    cmd = f'cd "{proj}" && {hf} render -o "{os.path.abspath(out)}" -q looks -w 2'
    subprocess.run(cmd, shell=True, check=True)

if __name__ == '__main__':
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    proj = os.path.join(os.path.dirname(os.path.abspath(out)), '_hf_' + os.path.splitext(os.path.basename(out))[0])
    total = build(spec, proj)
    print('composition', proj, total, 's')
    if '--build-only' not in sys.argv:
        render(proj, out)
        print('rendered', out)
