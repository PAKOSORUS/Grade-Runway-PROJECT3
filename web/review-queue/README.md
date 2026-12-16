# ตรวจห้องแชทรายวิชา (หน้า review-queue)

หน้าสำหรับ lecturer/admin ตรวจข้อความในห้องแชทรายวิชาที่ AI ติดธงหรือนักศึกษารายงาน: ซ่อนหรือคืนข้อความ ทุกการกระทำเรียก Backend (Cloud Functions: `listChannelModeration`, `reviewChannelMessage`) หน้านี้ไม่แตะ Firestore ตรง
(ระบบแชทแบบอนุมัติก่อนแสดงที่เคยอยู่ในหน้านี้ถูกลบแล้ว เอกสารเดิมอยู่ใน `docs/00-archived/`)

## ทดสอบกับ emulator ในเครื่อง (ไม่ต้องใช้โปรเจกต์จริงหรือแผน Blaze)
ต้องมี Java 21 ขึ้นไป (ตั้ง `JAVA_HOME` ถ้า PATH ยังเป็นรุ่นเก่า)

1. เปิด emulator ที่ราก repo (Auth, Firestore, Functions):

```bash
npx firebase emulators:start --only functions,firestore,auth --project demo-grade-runway
```

2. ใส่ข้อมูลและบัญชีทดสอบ (สคริปต์ปฏิเสธการรันถ้าไม่ได้ชี้ emulator):

```bash
cd functions
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/seed-emulator.js
```

3. เปิดหน้าเว็บจากโฟลเดอร์ `web` (ไม่ใช้ `file://` เพราะ ES module และทุกหน้าใช้โฟลเดอร์ `login/`, `shared/` ร่วมกัน จึงต้อง serve ทั้ง `web`):

```bash
npx serve web
```

4. เปิด `http://localhost:3000/login/#emulator` (ต้องมี `#emulator` จึงจะใช้ emulator `serve` ตัดค่า `?emulator=1` ทิ้งเมื่อ redirect) จะเห็นแถบ "โหมด emulator" แล้ว login ด้วยบัญชีที่สคริปต์ seed พิมพ์ไว้ หรือสมัครบัญชีใหม่ (ได้บทบาท student) ระบบพาไปหน้าตามบทบาท: admin → `/admin/`, lecturer → `/review-queue/`, นอกนั้น → `/dashboard/` ถ้าเปิดหน้าอื่นโดยไม่ได้ล็อกอินจะเด้งกลับมาหน้า login (reviewer1@example.test ฯลฯ รหัสผ่านใช้ได้เฉพาะใน emulator)

ข้อมูลใน emulator หายเมื่อปิด ต้อง seed ใหม่

## โหมดโปรเจกต์จริง
Cloud Functions deploy แล้วบนแผน Blaze (2026-12-15) ต้องมี `firebase-config.js`: คัดลอก `firebase-config.example.js` เป็น `firebase-config.js` แล้ววางค่า `firebaseConfig` ของเว็บแอป (ไฟล์นี้ถูก git ignore) บัญชีต้องมีเอกสาร `users/{uid}` ที่ `status: "active"` และ `roles` มี `lecturer` หรือ `admin`

## ข้อควรระวัง
- เป็น prototype ใช้กับข้อมูลตัวอย่างเท่านั้น
- ห้ามใส่ไฟล์ service account ในโฟลเดอร์นี้

