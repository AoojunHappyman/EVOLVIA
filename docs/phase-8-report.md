# Phase 8 · การทดสอบ ประสิทธิภาพ และการส่งมอบ

## ตรวจจากซอร์ส

ใช้ Node.js 24, Python 3.13 และ PostgreSQL 18 เปิดเทอร์มินัลที่โฟลเดอร์โครงการ ติดตั้งเครื่องมือ PostgreSQL ใน PATH หรือตั้ง DATABASE_URL ให้ชี้ฐานข้อมูลทดสอบแยก

```powershell
npm ci
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm run verify
.\.venv\Scripts\python.exe -m backend.local test
npx playwright install chromium firefox webkit
npm run test:e2e
.\.venv\Scripts\python.exe scripts/release.py
```

- verify ตรวจ ESLint, Vitest, TypeScript, Vite และเกณฑ์ประสิทธิภาพ
- Playwright เปิด FastAPI บนพอร์ต 8038 ใช้เว็บที่ Build แล้ว ทดสอบเส้นทางหน้าเว็บ การรันและย้อนดูผล การบันทึกและโหลดใหม่ รวมถึงการสำรองและกู้คืนจาก PostgreSQL บน Chromium, Firefox, WebKit และ Chromium จำลองจอสัมผัส 390 × 820
- หากติดตั้งจาก ZIP ให้ใช้ [คู่มือติดตั้ง](deployment.md) แทนขั้นตอนสำหรับนักพัฒนา

## เกณฑ์เริ่มต้น

| รายการ | เพดาน |
| --- | ---: |
| JavaScript แต่ละไฟล์ก่อนบีบอัด | 500,000 ไบต์ |
| JavaScript ไฟล์หลักหลัง gzip | 160,000 ไบต์ |
| JavaScript รวมทุกหน้าและ worker | 1,800,000 ไบต์ |
| เวลามัธยฐานย้อนทีละรอบ 5 ครั้งหลังไปที่รอบ 3,000 | 150 ms ต่อครั้ง |

เกณฑ์ใช้ผลจากงาน Build และการทดสอบใน Node ของโครงการเพื่อจับการถดถอย เวลาย้อนวัดเมื่อมีแคชและตรวจผลปลายทางซ้ำทั้ง Rules กับ Neural ความเร็วบนอุปกรณ์จริงขึ้นอยู่กับเครื่อง

## การส่งมอบ

GitHub Actions ทำงานเมื่อเปิด Pull Request, Push เข้า main, ส่งแท็กขึ้นต้นด้วย v หรือสั่งรันเอง ใช้ PostgreSQL แยกใน CI และเก็บ ZIP พร้อม SHA-256 เป็น artifact เมื่อผ่านทุกขั้น เฉพาะการ Push แท็ก v จะสร้าง GitHub Release แบบร่างให้ตรวจทาน การเผยแพร่จริงและการตั้งค่าโฮสต์ภายนอกยังเป็นขั้นตอนแยก
