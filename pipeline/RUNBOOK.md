# Chamcha nightly content run

Goal: everything the team uploaded to Google Drive since the last run is turned into ready-to-post media,
captions and an updated hub page by 08:00 Bangkok time. Nobody is watching the run: do not ask questions,
take the most reasonable reading, and write what you decided into the day's `note` on the hub page.

## Fixed facts

| What | Value |
|---|---|
| Hub repo | `nuttathus/chamcha-content-hub` (GitHub Pages: https://nuttathus.github.io/chamcha-content-hub/) |
| Team upload folder (Drive, anyone with link can add) | `1ontKmD9M9oJYh7vV0ziJ55BgEt2uR2Qr` "Uploads จากทีม" |
| Finished content folder (Drive, anyone with link can view) | `1ckySQ4JGgmfvNuBkwKzYQhZ7w5STSIxb` "Content โปรโมท ฉำฉา ธ.ค. 2569" |
| Run state | `pipeline/state.json` (`last_run_utc`, `processed` Drive file ids) |
| Time zone | Asia/Bangkok (UTC+7). "Today" = the Bangkok date when the run starts. |

## Steps

1. **Repo.** Attach and clone the hub repo (`add_repo` with push access, then the clone command it gives).
   Work in the clone. `pip install pillow-heif --break-system-packages` and
   `npm i --prefix /tmp/hf hyperframes@0.10.46` (set `HF_BIN=/tmp/hf/node_modules/.bin/hyperframes`).
   Python Playwright and ffmpeg are already installed; never run `playwright install`.
2. **Today's upload folder.** In the team upload folder, create a subfolder named today's date
   (`YYYY-MM-DD`) if it does not exist. Its link goes into `uploadFolders[today]` in `data/days.json`
   so the page's upload button opens it all day.
3. **Find new orders and uploads.** The team sends work two ways:
   - **Orders** from the hub's order page (`order.html` -> Apps Script in `apps-script/Code.gs`). Each order
     is a folder `Uploads จากทีม/YYYY-MM-DD/HHmm <sender>/` holding the files, `คำสั่งงาน.txt` and
     `order.json`. Find them with `search_files`:
     `'1ontKmD9M9oJYh7vV0ziJ55BgEt2uR2Qr' in ancestors and title = 'order.json' and createdTime > '<last_run_utc>'`
     (follow every page; drop ids already in `processed`). Get each with `download_file_content` and parse the JSON. (`read_file_content` adds Markdown escapes such as `\_` and `\[`; if you use it, strip the backslash before `_ [ ] * #` first.) An order whose `details` says "ทดสอบระบบ" is a test: add its ids to `processed` and make nothing.
     Fields: `sender`, `make` (`auto` | `reel` | `slideshow` | `carousel`), `languages` (`th`,`en`,`cn`),
     `channels` (`fb`,`ig`,`tiktok`,`rednote`), `details`, `notes`, `caption`, and `files[]` with `name`,
     `type` (`image`|`video`) and `ids`. One id = the whole file. Several ids = parts of one file in order
     (saved in the order's `_parts` folder, each ≤ 6 MB): download every part and join them
     (`cat p1 p2 p3 > name`) before normalizing.
   - **Loose uploads** dropped straight into Drive:
     `'1ontKmD9M9oJYh7vV0ziJ55BgEt2uR2Qr' in ancestors and (mimeType contains 'image/' or mimeType contains 'video/') and createdTime > '<last_run_utc>'`
     (follow every page). Drop ids already in `processed` and ids listed in any order. A file whose parent
     folder is an order folder (a folder inside a date folder) but that has no `order.json` yet is an order
     still being sent: leave it for the next run (do not add it to `processed`), unless it is more than a
     day old, then treat it as a loose upload.
   **If nothing is new: only do steps 2 and 9 (commit the new upload folder link and `last_run_utc`),
   then stop.** Make no media.
4. **Download.** `download_file_content` with `_save_result_to_file: true` for each file (or part) of
   10 MB or less. A loose file over 10 MB cannot come through the connector: skip it and list its name in
   the day's `note` ("ไฟล์ใหญ่เกิน 10 MB ยังไม่ได้ใช้: ... ส่งผ่านหน้าสั่งงานแทน ระบบจะแบ่งไฟล์ให้เอง").
   Normalize each file: `python3 pipeline/prep_media.py normalize IN work/norm/`.
5. **Look before you choose.** Open every normalized photo (and 3–4 frames of each video with
   ffmpeg) with the Read tool. Skip blurry, dark, duplicate or off-topic shots, receipts, documents
   and screenshots. Note what each good one actually shows; every on-screen line and caption must
   describe something visible, listed in "Shop facts" below, or written in the order's `details` / `caption`.
   Photos where a child's face is the clear subject: do not use them as a cover or first frame, and
   add to `note`: "มีรูปเด็ก ตรวจว่าได้รับอนุญาตจากผู้ปกครองก่อนโพสต์".
6. **Make the media** (in `work/out/`):
   - **Reels from team videos** — one TH-EN-CN reel and one CN reel per usable video (or one reel that
     strings 2–4 short videos together when they are under 6 s each). Write a spec and run
     `python3 pipeline/hf_build.py spec.json out.mp4` (see the docstring). 3–4 scenes of 4–7 s,
     an end card. Keep total length 15–35 s.
   - **Photo slideshow reel** — when there are 3+ good photos: 5–8 photo scenes of 2.6–3.2 s, TH and CN
     versions, same script.
   - **Carousels** — when there are 4+ good photos: 5–6 slides, cover first, an info slide last
     (where/how to get there). `python3 pipeline/carousel.py spec.json work/out/carousel`.
   - Look at 3 frames of every reel (`ffmpeg -ss T -i out.mp4 -frames:v 1`) and at every slide. Fix
     text that overflows, sits on a busy area, or breaks a Thai word across lines (add `<br>`).
   - **Orders come first and are made as asked.** For each order, make what `make` says from that
     order's files only: `reel` = a reel from its videos (or a photo reel if it has only photos),
     `slideshow` = photo slideshow reel, `carousel` = carousel, `auto` = choose by the rules above.
     Follow `notes` (opening shot, order, mood, on-screen lines) wherever the scripts allow; what they
     cannot do (music, voice-over, effects) goes into the day's `note` in one short line.
     Languages: make the TH-EN-CN version when `th` or `en` is ticked, the CN version when `cn` is ticked.
     Item `channels` = the order's channels. Write the `fb` caption only if fb, ig or tiktok is ticked,
     the `rednote` caption only if rednote is ticked.
     `details` and `caption` are facts from the team: they may be stated even when not in "Shop facts"
     (copy names, prices and dates exactly as written). If `caption` is filled, the Thai caption keeps
     its wording and meaning (fix only typos), and the other languages translate it; still add the
     keyword line and hashtags. Each item made from an order gets
     `"order": {"sender": "<sender>", "text": "<notes or details, ≤120 chars>"}` so the hub shows who asked.
     Unusable files in an order (blurry, dark): skip them and say which in `note`.
7. **Drive.** Create `YYYY-MM-DD` inside the finished content folder. Upload with `create_file`
   (`disableConversionToGoogleType: true`, `base64Content` as a `sha256:<hash>:<abs path>` file
   reference). The connector refuses uploads over ~7 MB: upload reels as
   `prep_media.py drive` copies (≤6.2 MB). Name files `Chamcha-YYYYMMDD-<what>-<TH|CN>.mp4`,
   `Chamcha-YYYYMMDD-IGFB-01.jpg`, `Chamcha-YYYYMMDD-Rednote-01.jpg`.
8. **Hub page.** For each reel: `prep_media.py web` into `previews/<id>.mp4` and
   `assets/<date>/<id>.jpg`. For slides: `prep_media.py thumb` per slide into `assets/<date>/`.
   Write the items + captions JSON and run `python3 pipeline/hub_add.py <today> items.json`
   (item format: see existing entries in `data/days.json`; `previewVideo`, `poster`, `files[].drive`,
   `channels`, `captions`, `next`). `next.device` is `ready` for everything the run makes;
   the text says "พร้อมโพสต์ ใส่เพลงจากในแอปตอนโพสต์" for reels.
   Bump `?v=N` on `app.js` and `style.css` in `index.html` only if you changed those files.
9. **State and publish.** Add every processed id (files, parts and `order.json`) to `pipeline/state.json`, set `last_run_utc` to the
   time this run started, commit ("Nightly content YYYY-MM-DD"), push to `main`.
   Wait ~60 s and open the live page with WebFetch to confirm the new day is listed.
10. **Report.** End with a short Thai summary: how many uploads, what was made, anything skipped and why.

## Captions

Write one caption per reel or carousel per audience:
- `fb` style (TikTok / IG / FB share one): Thai first, then one English line, then one Chinese line,
  then hashtags. 4–8 short lines with emoji bullets. Label `TikTok / IG / FB`.
- `rednote`: Chinese only, except the shop name line `Chamcha @ Doi Kham｜ฉำฉา ดอยคำ`. A title line
  under 20 characters first. Label `Rednote`.
Name keys `YYYYMMDD-<item id>` and `YYYYMMDD-<item id>-rn`.

Always work in one of these: ป่าใกล้เมือง ไม่ถึง 20 นาทีจากนิมมานและสนามบิน / under 20 minutes from Nimman
& the airport / 离宁曼路和机场不到20分钟; ร่มรื่นทั้งปี ใต้ต้นฉำฉายักษ์ / 大雨树下，全年绿荫.

Never write: "10 นาที", "อากาศดีตลอดปี" (there is a haze season), prices or menu items not in the list
below, opening hours other than below, discounts or events nobody uploaded a poster for or wrote in an
order's `details` / `caption`.

Hashtag banks (pick 6–10):
- TH: #ฉำฉาดอยคำ #คาเฟ่เชียงใหม่ #เที่ยวเชียงใหม่ #ร้านอาหารเชียงใหม่ #ป่าใกล้เมือง #คาเฟ่ใกล้นิมมาน #คาเฟ่ใกล้สนามบินเชียงใหม่ #คาเฟ่วิวดอย #พาลูกเที่ยว #วัดพระธาตุดอยคำ
- EN: #ChamchaDoiKham #ChiangMaiCafe #ChiangMai #ForestCafe #NimmanCafe #TreehouseCafe #KidsFriendlyCafe
- CN: #清迈 #清迈遛娃 #清迈陪读 #清迈亲子餐厅 #清迈咖啡 #清迈美食 #金山寺 #清迈森林咖啡 #宁曼路附近 #清迈机场附近 #树屋餐厅

## Shop facts (the only facts captions may state)

- ฉำฉา ดอยคำ / Chamcha @ Doi Kham, ข้างทางเข้าวัดพระธาตุดอยคำ ต.แม่เหียะ อ.เมือง เชียงใหม่; Chinese name of the temple: 金山寺.
- Open Mon–Fri 08:00–18:00, Sat–Sun 08:00–20:00. Phone 083 473 9494. LINE https://lin.ee/0iEC00R.
  FB @chamchadoikham, IG @chamcha_doikham, TikTok @chamchadoikham. Google Maps https://goo.gl/maps/uK7m5xwJnDcmofYw8
- Built around giant rain trees (ฉำฉา = 雨树). Air-conditioned glass room upstairs with garden and mountain views;
  open wooden decks; big lawn; free kids playground with sandpit; koi pond and fish feeding; pet-friendly;
  private seminar room (air-conditioned glass room, book on LINE); live music Sat–Sun; siphon coffee.
- Directions: from Chiang Mai head along the Chiang Mai–Hang Dong road toward Wat Phra That Doi Kham, pass the
  road up to the temple and continue ~500 m, turn left at the T-junction and drive ~1 km, keep right at the
  Y-junction, ~300 m to the shop.
- Menu (THB): ข้าวอบสับปะรด Pineapple Baked Rice 菠萝焗饭 179 · ต้มยำกุ้ง (ถ้วย) Tom Yum Kung 冬阴功汤 229 ·
  ไก่ผัดเม็ดมะม่วง Chicken with Cashew Nuts 腰果炒鸡 199 · กุ้งอบวุ้นเส้นฉำฉา Shrimp & Glass Noodle Pot 鲜虾粉丝煲 229 ·
  บล็อคโคลี่ผัดกุ้ง Stir-fried Broccoli with Shrimp 西兰花炒虾 180 · ยำตะไคร้กุ้งสด Spicy Lemongrass Salad with Shrimp 香茅鲜虾沙拉 199.
  Bingsu: ชาเขียว 139, ชาไทย 139, มะม่วง 159, มะพร้าว 179, เงาะ 179, เมลอน 199, โอรีโอ 129.

## Style

Brand green #1d3b22, gold accent #e8c46a, white text, Prompt font for Thai/English, Noto Sans CJK SC
for Chinese. The scripts already apply this; do not restyle per night.
