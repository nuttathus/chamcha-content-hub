#!/usr/bin/env python3
"""Prepare media files around the render step.

  python3 prep_media.py normalize IN OUT_DIR   -> photo (HEIC/PNG/JPG) as sRGB JPG, long side <= 2400px,
                                                 or video as H.264 MP4 (rotation applied). Prints the output path.
  python3 prep_media.py drive VIDEO OUT.mp4     -> copy under 6.2 MB for the Google Drive connector (2-pass)
  python3 prep_media.py web VIDEO OUT.mp4 POSTER.jpg [poster_second]
                                              -> 540x960 preview for the hub page + 480px poster
  python3 prep_media.py thumb IMG OUT.jpg       -> 480px wide thumbnail for the hub page
"""
import os, subprocess, sys, json

def run(cmd):
    subprocess.run(cmd, check=True)

def duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', path],
                         capture_output=True, text=True, check=True).stdout
    return float(json.loads(out)['format']['duration'])

def normalize(src, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    base, ext = os.path.splitext(os.path.basename(src)); ext = ext.lower()
    if ext in ('.mp4', '.mov', '.m4v', '.webm', '.3gp'):
        out = os.path.join(out_dir, base + '.mp4')
        run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', "scale='if(gt(iw,ih),-2,min(1080,iw))':'if(gt(iw,ih),min(1080,ih),-2)'",
             '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', out])
        print(out); return out
    from PIL import Image, ImageOps
    if ext in ('.heic', '.heif'):
        import pillow_heif
        pillow_heif.register_heif_opener()
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    im.thumbnail((2400, 2400))
    out = os.path.join(out_dir, base + '.jpg')
    im.save(out, quality=92)
    print(out); return out

def drive_copy(src, out, limit_mb=6.2):
    d = duration(src)
    kbps = int(limit_mb * 8 * 1024 / d) - 48
    log = out + '.pl'
    run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-c:v', 'libx264', '-preset', 'medium', '-b:v', f'{kbps}k', '-pass', '1',
         '-passlogfile', log, '-an', '-f', 'null', '/dev/null'])
    run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-c:v', 'libx264', '-preset', 'medium', '-b:v', f'{kbps}k', '-pass', '2',
         '-passlogfile', log, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '32k', '-movflags', '+faststart', out])
    for f in os.listdir(os.path.dirname(os.path.abspath(out))):
        if f.startswith(os.path.basename(log)):
            os.remove(os.path.join(os.path.dirname(os.path.abspath(out)), f))
    print(out, os.path.getsize(out))

def web(src, out, poster, sec='2'):
    run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', 'scale=540:960', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
         '-maxrate', '1200k', '-bufsize', '2400k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', out])
    run(['ffmpeg', '-v', 'error', '-y', '-ss', str(sec), '-i', src, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', poster])
    print(out, poster)

def thumb(src, out):
    from PIL import Image
    im = Image.open(src).convert('RGB')
    im = im.resize((480, round(im.height * 480 / im.width)), Image.LANCZOS)
    im.save(out, quality=80)
    print(out)

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'normalize': normalize(sys.argv[2], sys.argv[3])
    elif cmd == 'drive': drive_copy(sys.argv[2], sys.argv[3])
    elif cmd == 'web': web(sys.argv[2], sys.argv[3], sys.argv[4], *(sys.argv[5:6]))
    elif cmd == 'thumb': thumb(sys.argv[2], sys.argv[3])
    else: sys.exit(__doc__)
