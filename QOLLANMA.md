# Taklifnomani ishga tushirish (bepul, doimiy ishlaydi)

Fayllar:
- `index.html` — taklifnoma sayti
- `Code.gs` — tilaklar, javoblar va Telegram uchun backend (Google Apps Script)
- `music.mp3` — siz tanlagan musiqa (o'zingiz qo'shasiz, nomi aynan shunday bo'lsin)

## 1. Telegram bot va guruh (5 daqiqa)
1. Telegramda rasmlar uchun yangi guruh oching.
2. @BotFather ga `/newbot` yozing, botga nom bering va **token**ni nusxalab oling.
3. Botni guruhga qo'shing va guruhga istalgan xabar yozing.
4. Guruhning taklif havolasini oling: Guruh → Taklif havolasi (`https://t.me/+...`).

## 2. Backend: Google Sheets + Apps Script (10 daqiqa)
1. Google Drive'da yangi Google Sheets oching (masalan "To'y taklifnoma").
2. Kengaytmalar → Apps Script. Ichidagi kodni o'chirib, `Code.gs` matnini qo'ying va saqlang.
3. Chapdagi ⚙ Loyiha sozlamalari → Script Properties:
   - `BOT_TOKEN` = BotFather bergan token
   - `GROUP_CHAT_ID` = 4-qadamda topiladi
   - `RSVP_CHAT_ID` (ixtiyoriy) = "Kelaman/Bora olmayman" javoblari keladigan chat
4. Funksiyalar ro'yxatidan `setup` ni tanlab ▶ Run bosing (ruxsat so'raydi — Allow).
5. `findChatId` ni ishga tushiring → Execution log'da guruh ID chiqadi (`-100…`). Uni `GROUP_CHAT_ID` ga yozing.
6. `testTelegram` ni ishga tushiring — guruhga sinov xabari kelishi kerak.
7. Deploy → New deployment → turi: **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy → havolani (`…/exec`) nusxalang.

## 3. index.html ichidagi sozlamalar
Fayl oxiridagi `CFG` blokini to'ldiring:
```
telegram: "https://t.me/+...",
card: "8600 ....",  cardOwner: "ISM F.",  cardBank: "Uzcard",
api: "https://script.google.com/macros/s/.../exec",
lat: 37.xx, lng: 67.xx   // to'yxona lokatsiyasi
```

## 4. Hosting — GitHub Pages (bepul, noutbuk o'chiq bo'lsa ham ishlaydi)
1. github.com'da ro'yxatdan o'ting, yangi **public** repository oching (masalan `elbek-maftuna`).
2. "Add file → Upload files" orqali `index.html` va `music.mp3` ni yuklang.
3. Settings → Pages → Branch: `main` / root → Save.
4. 1–2 daqiqadan so'ng havola tayyor: `https://<login>.github.io/elbek-maftuna/`

Muqobil: Netlify yoki Cloudflare Pages (papkani sudrab tashlash). Xohlasangiz `elbek-maftuna.uz` kabi o'z domeningizni ham ulash mumkin.

## Keyin o'zgartirish
- Matn, sana, karta, havolalar → `index.html` ni tahrirlab, GitHub'ga qayta yuklang (havola o'zgarmaydi).
- Nomaqbul tilakni yashirish → Sheets'dagi "Tilaklar" varag'ida "Ko'rinsin" = FALSE.
- Kim kelishini ko'rish → "Javoblar" varag'i.
