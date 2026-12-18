#!/usr/bin/env python3
"""Add items (and captions) to the hub page data.

  python3 hub_add.py DATE items.json

items.json = {
  "captions": {"20261219-reel": "caption text", ...},          # new caption keys, optional
  "captionLabels": {"20261219-reel": "TikTok / IG / FB"},       # button labels for those keys
  "uploadFolder": "https://drive.google.com/drive/folders/...", # optional, the day's team-upload folder
  "note": "ข้อความแจ้งทีม เช่น ไฟล์ที่ข้ามไป",                     # optional, shown under the day heading
  "items": [ ...item objects in the data/days.json format... ]
}
New items go to the top of that day. Re-running with the same item id replaces that item.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data', 'days.json')

def main(date, path):
    new = json.load(open(path))
    d = json.load(open(DATA))
    d.setdefault('captions', {}).update(new.get('captions', {}))
    d.setdefault('captionLabels', {}).update(new.get('captionLabels', {}))
    day = next((x for x in d['days'] if x['date'] == date), None)
    if not day:
        day = {'date': date, 'uploadFolder': '', 'items': []}
        d['days'].append(day)
    if new.get('uploadFolder'):
        day['uploadFolder'] = new['uploadFolder']
    if new.get('note'):
        day['note'] = new['note']
    ids = {it['id'] for it in new.get('items', [])}
    day['items'] = new.get('items', []) + [it for it in day['items'] if it['id'] not in ids]
    d['days'].sort(key=lambda x: x['date'], reverse=True)
    json.dump(d, open(DATA, 'w'), ensure_ascii=False, indent=2)
    print('day', date, 'items', len(day['items']))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
