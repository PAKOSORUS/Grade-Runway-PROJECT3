# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## สถานะของโปรเจกต์

โปรเจกต์นี้เริ่มมีซอร์สโค้ดแล้ว (backend ที่ `functions/`, หน้าเว็บ prototype ที่ `web/`, สคริปต์ที่ `scripts/` และ `firebase/`) ควบคู่กับพื้นที่เอกสาร requirements/design ใน `docs/` ความคืบหน้าของแต่ละส่วนไม่เท่ากัน ให้ตรวจสถานะจริงของแต่ละไฟล์ก่อนอ้างอิงหรือแก้ไข อย่าเชื่อคำอธิบายสถานะที่เขียนไว้ในเอกสารฉบับเก่า เอกสารชั้น logical (`architecture.md`, `api-spec.md`, `db-spec.md`) ยังตั้งใจเขียนแบบไม่ผูก tech stack ส่วนการตัดสินใจเรื่อง technology และ mapping ไปยัง Firestore อยู่ที่ `docs/02-design/02-technical/technology-stack.md` (ที่เดียว) **deploy ขึ้น Firebase จริงแล้ว: Hosting, Firestore Rules, Indexes และ Cloud Functions** (`https://grade-runway-project.web.app`, โปรเจกต์ `grade-runway-project` แผน Blaze) คำสั่งคือ `firebase deploy --only hosting,firestore:rules,firestore:indexes` และ `firebase deploy --only functions` Functions deploy ครั้งล่าสุดเมื่อ 2026-12-16 ครบ 45 ตัวตรงกับที่ export ใน `functions/index.js` (callable รุ่น 2 จำนวน 44 ตัว region `us-central1` Node 22 + Firestore trigger `moderateChannelMessage` region `asia-southeast1` ซึ่งต้องอยู่ region เดียวกับ Firestore) รวมห้องแชทรายวิชา (callable 6 ตัวใน `lib/channels.js` + trigger) ที่ deploy แล้ว ตรวจด้วย `firebase functions:list` ถ้าเพิ่มหรือแก้ฟังก์ชันต้อง deploy ใหม่เองและตรวจรายการซ้ำ (ต้อง deploy `firestore:indexes` ด้วยเมื่อเพิ่ม index) เมื่อจำนวนเปลี่ยนให้แก้เลข 45 ด้านบน (โค้ดบน branch `feature/ai-quiz` เพิ่ม callable `generateQuiz` เป็นตัวที่ 46 แต่ยังไม่ได้ deploy ให้แก้เป็น 46 หลัง deploy และตรวจ `functions:list`) ข้อมูลบน Firestore จริงเริ่มว่าง (ห้ามรันสคริปต์ seed กับโปรเจกต์จริง สคริปต์ seed ใช้กับ emulator เท่านั้น) การเรียก AI ทั้งหมดอยู่ที่ `functions/lib/ai-gateway.js` (callable `askRunwayCoach`, `analyzeNegative`, `summarizeMessage` ผูก secret `OPENROUTER_API_KEY` ใน Secret Manager เฉพาะสามตัวนี้, `setGlobalOptions({ maxInstances: 5 })`) `askRunwayCoach` สร้างข้อมูลส่ง AI เองจาก `selfReportedCourses`+`courseCatalog`+เกณฑ์เกรด (client ส่งแค่เกรดที่ตั้งเป้ากับ `lang`) ตอบ plan-stale ก่อนเพดาน 10 ครั้งต่อวัน Asia/Bangkok (ตัวนับ `aiUsage/{uid}`) ก่อน deploy ต้องรัน `firebase functions:secrets:set OPENROUTER_API_KEY` (ในเครื่องใช้ `functions/.secret.local` ที่ git ignore) และ deploy `--only functions` ก่อนแล้วค่อย `--only hosting` predeploy คัดลอก `web/dashboard/simulator.js` กับ `web/shared/ai.js` ไป `functions/lib/shared/` (git ignore) เพื่อใช้ซอร์สเดียวกับหน้าเว็บ หน้าเว็บไม่ใช้ `openrouter-config.js` แล้ว ฟีเจอร์ที่เรียก backend ทดสอบกับ emulator ได้เช่นเดิม

## คำสั่งที่ใช้บ่อย

Backend (รันใน `functions/`, ต้องมี Java 21 ขึ้นไปสำหรับ Firestore emulator และ Node 22):

```bash
cd functions && npm install
npm test                                                    # เปิด Firestore emulator แล้วรันทุกเทสต์
firebase emulators:exec --only firestore --project demo-grade-runway "node --test --test-concurrency=1 test/chat.test.js"   # รันไฟล์เดียว (ต้องผ่าน emulators:exec เพราะเทสต์ใช้ Firestore emulator)
npm run emulators                                           # เปิด emulator functions+firestore สำหรับลองมือ
```

ไม่มี lint/build step หน้าเว็บ (`web/admin`, `web/review-queue`, `web/dashboard`) เป็น HTML + ES module ล้วน ไม่มี bundler ทดสอบมือกับ emulator ตามขั้นตอนใน `web/review-queue/README.md` (เปิด emulator รวม auth, รัน `functions/scripts/seed-emulator.js` พร้อมตั้ง `FIRESTORE_EMULATOR_HOST`/`FIREBASE_AUTH_EMULATOR_HOST`, แล้ว `npx serve web` และเปิด `http://localhost:3000/login/#emulator`) การรันหน้าเว็บกับโปรเจกต์จริงต้องคัดลอก `web/review-queue/firebase-config.example.js` เป็น `firebase-config.js` (ถูก git ignore)

## สถาปัตยกรรมโค้ด

- **Client ไม่แตะ Firestore ตรง** หน้าใน `web/` เรียก callable function เท่านั้น ยกเว้น Security Rules (`firebase/firestore.rules`) ที่อนุญาตเฉพาะ `lecturer`/`admin` ที่ `active` อ่าน `chatMessages` ตรง การเขียนทุกอย่างและ collection อื่นปฏิเสธทั้งหมด (NFR-04, NFR-06 ต้องการให้ backend กรองข้อความที่ยังไม่อนุมัติและตัดชื่อผู้ส่ง)
- **รูปแบบ handler:** logic อยู่ใน `functions/lib/*.js` เป็นฟังก์ชัน `(db, auth, data)` ที่ทดสอบกับ emulator ได้โดยตรง `functions/index.js` ห่อแต่ละตัวด้วย `wrap()` เป็น callable ฟังก์ชันใหม่ที่ client เรียกต้อง export ใน `index.js` ด้วย (`test/exports.test.js` ตรวจเรื่องนี้)
- **สิทธิ์:** ตัวตนมาจาก Firebase Auth แต่บทบาทอ่านจาก `users/{uid}.roles` (`student`/`advisor`/`lecturer`/`admin`) ผ่าน `lib/access.js` (`requireActiveUser`, `requireRole`) id เอกสาร `users` ต้องเท่ากับ Auth uid การอ่านข้อมูลผู้เรียนต้องผ่าน `requireLearnerAccess` ใน `lib/learners.js`
- **Audit:** การเปลี่ยนค่าตั้งต้นและบัญชีบันทึกลง `configChangeAudits` ผ่าน `lib/audit.js` และการตัดสินข้อความลง `auditEvents` ในธุรกรรมเดียวกับการเปลี่ยนสถานะ ทั้งสอง collection เพิ่มอย่างเดียว
- **แชทที่ผ่านการตรวจ** (`lib/chat.js`): ล็อก token ของผู้ตรวจเก็บแยกที่ `reviewLocks/{messageId}` (client อ่านไม่ได้) ไม่เก็บบนเอกสารข้อความ คำตัดสินเป็นฟิลด์ `decision` ส่งใหม่หลังถูกปฏิเสธได้ครั้งละหนึ่งผ่านฟิลด์ `resubmitOfId`
- **ข้อมูลการเรียน:** `lib/sync.js` นำเข้าข้อมูลแบบไม่ผูกแหล่ง (`importLearningData`) แต่ละแถวระบุผู้เรียนด้วย `learnerId` หรือ `email` อย่างใดอย่างหนึ่ง (`email` จับคู่แบบไม่สนตัวพิมพ์กับ `users.email` ของบัญชี `student` แล้วเก็บเป็น `learnerId` เสมอ ไม่เก็บอีเมลลง record อีเมลที่ไม่ตรงหรือตรงหลายบัญชีถูกข้ามและรายงาน ถ้าข้ามจนไม่เหลือผู้เรียนเลยนับเป็นรอบล้มเหลว `incomplete` ข้อมูลเดิมไม่ถูกแทนที่) บันทึก `syncRuns`/`syncState` และ `lib/risk.js` ประเมินความเสี่ยงด้วยกฎ threshold (`lib/thresholds.js`) ยังไม่มี scheduler ตั้งเวลาอัตโนมัติ

## ระบบ Grade Runway (โค้ด)

ระบบติดตามความเสี่ยงการเรียนของผู้เรียน + แชทแนะนำแนวทางการเรียนระหว่างนักศึกษาที่ผ่านการตรวจของอาจารย์/Admin ก่อนเผยแพร่ ข้อมูลในหัวข้อนี้อ่านจากโค้ดใน `functions/`, `web/` และ `firebase/` (ไม่ได้มาจาก spec) ถ้าโค้ดเปลี่ยนให้แก้ที่นี่ด้วย

### โครงสร้างโฟลเดอร์
- `web/login/` หน้าเข้าสู่ระบบ/สมัครบัญชี (Firebase Auth) ทุกหน้าอื่นเด้งมาที่นี่ถ้าไม่ล็อกอิน และหลังล็อกอินไปหน้าตามบทบาท (admin → `admin/`, lecturer → `review-queue/`, นอกนั้น → `dashboard/`) เรียก `registerSelf`/`getMyProfile`
- `web/shared/` ใช้ร่วมกันทุกหน้า (ต้อง serve จาก `web/` เพราะ import ข้ามโฟลเดอร์): `roles.js` ตารางหน้า ↔ บทบาทตาม `ACL.md` (ไม่มี DOM/import ทดสอบใน `functions/test/roles.test.js`), `nav.js` (`homeFor`, `goHome`, `goToLogin` คง hash `#emulator`), `guard.js` (`enterPage` อ่านบทบาทจาก `getMyProfile` ทุกครั้งที่โหลดหน้า ไม่เก็บใน storage แล้วกันหน้า/แสดงเมนู), `ai.js` (ล้วน ไม่มี DOM/network/import ซอร์สเดียวที่หน้าเว็บและ backend ใช้ร่วมกัน: prompt, `parseNegative`/`parseSummary`/`buildSummaryInput`, `buildCoachInput`/`canAskCoach`/`parseCoachPlan` ทดสอบใน `functions/test/ai.test.js` ไม่เรียก AI เอง การเรียก AI อยู่ที่ `functions/lib/ai-gateway.js` เท่านั้น: `analyzeNegative` และ `summarizeMessage` ส่งแค่เนื้อหาข้อความ (กับ `previous {content, reason}`) timeout 15/25 วินาที, `askRunwayCoach` timeout 30 วินาที `buildCoachInput` คือ object ที่ส่งให้ AI (ชื่อวิชา หน่วยกิต เกรดจริง เกรดที่ตั้งเป้า และตัวเลขจาก `simulate()` ไม่มี id/ชื่อ/อีเมล) `parseCoachPlan` ตัดวิชาที่ AI แต่งขึ้นออก ไม่บันทึกแผนลง Firestore) หน้าใหม่ต้องมี `<nav id="nav" hidden></nav>` ใต้ `<header>` และเรียก `enterPage` ก่อนโหลดข้อมูล; `theme.css` คือโครงหน้าแบบระบบทะเบียนตาม `docs/02-design/DESIGN.md` (แถบหัว + เมนูข้างซ้าย + การ์ดมีแถบหัว + หัวตารางสี brand + ปุ่ม pill, จอแคบกว่า 1024px เมนูข้างเป็น drawer) ทุกหน้าโหลดไฟล์นี้**หลัง** `<style>` ของหน้าเอง และ `logo.svg` คือโลโก้ของ Grade Runway (ห้ามใช้ตรามหาวิทยาลัย) `renderNav` ใน `guard.js` สร้างเมนูข้างพร้อมไอคอนและ breadcrumb `หน้าหลัก / <ชื่อหน้า>` เหนือ `<h1>` (หน้าใหม่ต้องมี `main > h1`) ส่วน `tabs.js` สร้าง pill tab แถวเดียวจาก `<div class="pill-tabs" data-tabs>` กับ `data-tab="ชื่อแท็บ"` (เรียงด้วย `data-tab-order` ได้) บนแต่ละส่วน โดยสลับด้วย class `tab-off` เท่านั้น ห้ามใช้ attribute `hidden` เพราะ `app.js` ของแต่ละหน้าใช้ `hidden` อยู่ แท็บที่ส่วนของมันถูก `app.js` ซ่อนจะไม่แสดง และถ้าเหลือแท็บเดียวจะซ่อนทั้งแถบ `i18n.js` คือโมดูลภาษา (ล้วน ไม่มี DOM/import ทดสอบใน `functions/test/i18n.test.js`): dictionary `th`/`en` ต้องมี key ตรงกันและไม่ว่าง, `t(key, params)`, `getLang`/`setLang`/`onLangChange` ภาษาเริ่มต้นอังกฤษ (สลับเป็นไทยได้) เก็บใน localStorage เฉพาะ `gr.lang` = `th`/`en` (ห้ามเก็บ roles) ข้อความที่ Backend/ai.js สร้างเป็นภาษาไทย (error, เหตุผลความเสี่ยง, คำแนะนำ, เหตุผลแจ้งเตือน รวมรายการเก่า) แปลตอนแสดงผลด้วย `translateBackend` ใน `backend-text.js` (ตาราง [ไทย, อังกฤษ] แก้ Backend ไม่ได้แตะ; `functions/test/backend-text.test.js` ล้มถ้าข้อความไทยใหม่ใน `functions/lib` ไม่มีแถวในตาราง) ส่วน `i18n-dom.js` (ใส่ `<script type="module" src="../shared/i18n-dom.js">` ทุกหน้า) ใส่ปุ่ม EN | TH ใน header, แปล `data-i18n` / `data-i18n-aria-label|placeholder|title`, แท็บใช้ `data-tab-key`, และตั้ง `<html lang>` `roles.js` เก็บ `labelKey` ไม่ใช่ข้อความ ส่วน `password-toggle.js` ผูกปุ่มรูปตา (`data-toggle-password="<id ช่อง>"`) กับช่องรหัสผ่าน หน้า login เป็นการ์ดสองคอลัมน์ตาม `DESIGN.md` §8.9 (`.login-card` ใน `theme.css`) ช่องที่มี `required` ได้ดอกจันแดงจาก CSS ใน `theme.css` โดยไม่แตะ id/name ใส่ class `has-nav` ให้ `<body>` เติมชื่อบทบาทลง `#whoRole` และผูกปุ่ม `#navToggle` หน้าที่ต้องล็อกอินวาง `#who` (`#whoText`, `#whoRole`, `#logout`) ไว้ใน `<header>` ไม่ใช่ใน `<main>`
- `web/admin/` หน้า Admin: นโยบายระบบ, รายการวิชากลาง (แท็บ "รายวิชา": เพิ่ม แก้ชื่อ/หน่วยกิต ปิด/เปิดใช้งาน ลบไม่ได้), กฎ threshold, นำเข้าข้อมูลการเรียน (ไฟล์ JSON หรือ CSV: `csv-import.js` แปลง CSV แบบหนึ่งแถวต่อผู้เรียน+วิชา+ภาคเรียนเป็นรูปแบบกลางในเบราว์เซอร์แล้วใส่ในกล่องข้อความให้ตรวจก่อนกดนำเข้า เป็นโมดูลล้วน ไม่มี DOM/import ทดสอบใน `functions/test/csv-import.test.js` ช่องที่ค่าผิดส่งต่อตามเดิมให้ Backend ปฏิเสธทั้งรอบตาม FR-19 ไฟล์ตัวอย่าง `functions/scripts/sample-learning-data.csv` ต้องตรงกับ `SAMPLE_CSV`), บัญชีและบทบาท, ความสัมพันธ์ครู-ผู้เรียน (กำหนด/ยุติ/โอน + ตารางความสัมพันธ์ที่มีอยู่ทั้ง `active` และ `ended` จาก `listAssignments`), ประวัติการเปลี่ยนแปลง
- `web/dashboard/` หน้าผู้เรียน (ดูสถานการณ์การเรียนของตน) และครูที่ปรึกษา (ดูผู้เรียนในความดูแล อ่านอย่างเดียว) บัญชีที่มีบทบาท `student` เห็นฟอร์มส่งข้อความแนะนำ (`sendMessage`) และรายการข้อความของตน (`listMyMessages`: สถานะ + เหตุผลถ้าถูกปฏิเสธ ไม่มีข้อมูลผู้ตรวจ) ฟอร์มตัดสินว่าแสดงหรือไม่จาก `getMyProfile` และบัญชี `student` เห็น Runway Simulator (`simulator.js` คำนวณล้วน ไม่มี DOM/import ทดสอบใน `functions/test/simulator.test.js`, `simulator-ui.js` ส่วนหน้าจอ) ที่เรียก `listCourseCatalog`/`listMyCourses`/`saveMyCourse`/`deleteMyCourse` (dropdown มีช่องค้นหา เลือกวิชาจากรายการกลางแล้วกรอกแค่เกรด หน่วยกิตอ่านอย่างเดียว วิชาที่ Admin ปิดแล้วแสดงป้ายในแถวเดิม) และใต้ผลลัพธ์มี Runway Coach (`simulator-ui.js`): ปุ่ม "ขอแผนจาก AI" เรียก callable `askRunwayCoach` ส่งแค่เกรดที่ตั้งเป้าของวิชาที่ยังไม่มีเกรดกับภาษา ส่วนข้อมูลที่ส่งไป OpenRouter จริง backend ประกอบเองจากแถวรายวิชา+รายการวิชากลาง+เกณฑ์เกรด ช่อง "ดูข้อมูลที่จะส่งให้ AI" ประกอบที่หน้าเว็บด้วย `buildCoachInput` ตัวเดียวกัน (ข้อความความเป็นส่วนตัวของการ์ดบอกเรื่องนี้ ห้ามลบ) เก็บแผนในหน่วยความจำของหน้าเท่านั้นและซ่อนเมื่อข้อมูลวิชาเปลี่ยน ใช้ได้บนเว็บจริงเมื่อตั้ง secret แล้ว
- `web/quiz/` ควิซทบทวนจาก AI (เมนู "ควิซทบทวน", `roles.js` key `quiz`, เฉพาะ `student`): เลือกวิชา `active` จาก `listCourseCatalog` วางเนื้อหา 200-3000 ตัวอักษร เรียก callable `generateQuiz` (`ai-gateway.js`) ครั้งเดียวได้ 5 ข้อ + ชาเลนจ์ 1 ข้อ (ชาเลนจ์ปลดล็อกที่หน้าเว็บหลังตอบครบ 5 ข้อ) ผล ข้อสอบ และคะแนนอยู่ในหน่วยความจำของหน้าเท่านั้น ไม่บันทึก Firestore ไม่เกี่ยวกับ `risk.js` ส่ง AI แค่ชื่อวิชาจากรายการกลางกับข้อความที่วาง `parseQuiz` (`web/shared/ai.js`) ตรวจรูปแบบและตรวจว่า `evidence` ของทุกข้ออยู่ในเนื้อหาที่วางจริง (เทียบโดยตัดช่องว่างทั้งหมด) ตัวนับ `quizDay`/`quizCalls`/`quizCount` อยู่ใน `aiUsage/{uid}` เอกสารเดียวกับ Coach ห้ามเขียนเอกสารนี้ด้วย `set` ที่ไม่มี `merge`: ใช้ได้วันละ 5 ครั้งที่ออกข้อสอบสำเร็จ และเรียก AI รวมทุกผลลัพธ์ไม่เกิน 15 ครั้ง จองตัวนับในธุรกรรมก่อนเรียก AI
- `web/index.html` เด้งไป `login/` (ลบ `web/ai-test/` และ `openrouter-config.example.js` แล้ว `web/` ไม่ใช้ `openrouter-config.js` และไม่มีคีย์)
- `web/review-queue/` หน้าผู้ตรวจ (lecturer/admin): ล็อกข้อความ ระบุเชิงลบ/ไม่เชิงลบ อนุมัติ/ปฏิเสธ ปลดล็อก และเก็บ `firebase-config.js` ที่สามหน้าใช้ร่วมกัน
- **ห้องแชทรายวิชา (community chat)** หน้า `web/chat/` (เมนู "ห้องแชท" ในแถบข้าง, `roles.js` key `chat`, เฉพาะ `student`; ไม่ใช่แท็บใน dashboard แล้ว): หนึ่งห้องต่อวิชาที่ `active` ใน `courseCatalog` (วิชาที่นักศึกษาเลือกใน Simulator ขึ้นก่อน) ส่งแล้วเห็นทันที ไม่ผ่านคิวอนุมัติ (โหมดเดียวกับ `lib/chat.js` คนละ collection คนละ flow ของเดิมไม่ถูกลบ แต่หน้าเว็บไม่เรียกแล้ว) หน้าเว็บดึงข้อความด้วย `listChannelMessages` ทุก 5 วินาที (cursor + `hiddenIds`) ไม่มี realtime listener เพราะ Rules ปิดการอ่านทั้งหมด ความปลอดภัยทำหลังส่ง: (1) ก่อนบันทึก `lib/blocklist.js` กรองคำหยาบ (รายการอยู่ใน `blocklist-words.json` ไม่ใช่ใน `.js` เพื่อไม่ให้เทสต์ backend-text นับเป็นข้อความที่ต้องแปล) + จำกัด 20 ข้อความ/นาที/คน (`chatRate/{uid}`) (2) หลังบันทึก trigger `moderateChannelMessage` (`lib/moderation.js`) ส่งเฉพาะเนื้อหาข้อความให้ AI ผ่าน `callModel` ของ `ai-gateway.js` ถ้าติดธงจะซ่อนและเข้าคิวตรวจ ยกเว้น `self_harm` ที่ยังแสดงแต่เข้าคิวตรวจ ถ้า AI ล่ม = fail open (`moderation.state = skipped`) (3) ปุ่มรายงาน: นักศึกษา 3 คนต่างกันรายงานแล้วซ่อนทันที (4) `web/review-queue/` มีการ์ด "ตรวจห้องแชทรายวิชา" (`listChannelModeration`, `reviewChannelMessage` ซ่อน/คืน) ผู้ตรวจห้ามตรวจข้อความที่ตัวเองส่ง ทุกการซ่อนอัตโนมัติและการตัดสินลง `auditEvents` ในธุรกรรมเดียวกัน
- `functions/lib/` logic ทั้งหมดของ backend แยกตามเรื่อง: `access` (สิทธิ์), `accounts`, `register` (สมัครเอง/อ่านโปรไฟล์ตน), `chat`, `courses` (รายวิชาที่นักศึกษาเลือกจากรายการกลางพร้อมเกรด สำหรับ Runway Simulator), `catalog` (รายการวิชากลางที่ Admin จัดการ), `sync`, `risk`, `thresholds`, `policy`, `situation`, `learners`, `history`, `audit`, `errors`, `migrate-locks`
- `firebase/firestore.rules` Security Rules (ทดสอบใน `functions/test/rules.test.js`)

### Collection ใน Firestore (ที่โค้ดใช้จริง)
| Collection | ช่องสำคัญ |
|---|---|
| `users/{authUid}` | `name`, `email`, `roles[]`, `status`, `source` (`admin` | `self`) |
| `advisorAssignments` | `advisorId`, `learnerId`, `advisorName`, `learnerName`, `status`, `source` |
| `chatMessages` | `senderId`, `senderName`, `content`, `status`, `sentAt`, `resubmitOfId`, `decision {reviewerId, outcome, negative, reason, at}`, `aiSuggestion {topic, cautions[], addressedPreviousReason}` + `aiSuggestionAt`/`aiSuggestionBy` (สรุป AI ล่าสุด เขียนทับได้ ผ่าน `saveAiSummary` เท่านั้น ห้ามส่งให้ student) |
| `chatMessages/{id}/aiLog` | `input` (เฉพาะ `content` + `previous {content, reason}` ไม่มีชื่อ/id), `output`, `model`, `savedBy`, `createdAt` เพิ่มอย่างเดียวต่อการเรียก AI หนึ่งครั้ง ไม่มี rule ใดตรงกัน client ถูกปฏิเสธทั้งหมด |
| `channelMessages` | ห้องแชทรายวิชา: `courseId` (id ใน `courseCatalog`), `senderId`, `senderName`, `content` (≤1000), `status` (`visible` \| `hidden`), `sentAt`, `hiddenAt`, `reportCount`, `needsReview`, `moderation {state: pending/clear/flagged/skipped, category, by, at}`, `reviewedBy`/`reviewedAt` ไม่มี rule ใดตรงกัน client ถูกปฏิเสธทั้งหมด (`rules.test.js` คุมไว้) เข้าถึงผ่าน `lib/channels.js` เท่านั้น |
| `channelMessages/{id}/reports/{uid}` | `at` หนึ่งเอกสารต่อผู้รายงาน (กันนับซ้ำ) |
| `chatRate/{uid}` | `windowStart` (ms), `count` ตัวจำกัดอัตราการส่ง |
| `reviewLocks/{messageId}` | `holderId`, `token`, `expiresAt` (มีเฉพาะตอนถูกล็อก) |
| `auditEvents` | `type` (`lock`, `resubmit`, `review_decision`, `decision_rejected`, `unlock_manual`, `unlock_expired`, `ai_summary`, `course_save`, `course_delete`, `channel_auto_hide`, `channel_flag`, `channel_report`, `channel_report_hide`, `channel_review`), `at` |
| `courseCatalog/{รหัสวิชา normalize}` | `code`, `name` (≤100), `credits` (>0, ≤12), `status` (`active` \| `inactive`), `createdAt`, `updatedAt` รายการวิชากลางที่ Admin จัดการ (`lib/catalog.js`: `listCourseCatalog` student เห็นเฉพาะ `active` และ 4 ฟิลด์ / admin เห็นทุกวิชา, `saveCatalogCourse`, `setCatalogCourseStatus` admin เท่านั้น ลบไม่ได้ รหัสแก้ไม่ได้ ไม่เกิน 2000 วิชา) `risk.js` ห้ามอ่าน |
| `selfReportedCourses` | `learnerId`, `catalogCourseId`, `grade` (0-4.0 ตามสเกล หรือ `null` = ยังไม่มีเกรด), `source` (`self-reported` เสมอ), `createdAt`, `updatedAt` นักศึกษาเลือกวิชาจาก `courseCatalog` แล้วกรอกเกรดเอง (ไม่เก็บชื่อ/หน่วยกิต ใช้ค่าปัจจุบันของรายการกลาง; แถวเก่าที่ไม่มี `catalogCourseId` ถูกข้าม) ยังไม่ยืนยันกับมหาวิทยาลัย ใช้กับ Runway Simulator เท่านั้น `risk.js` ห้ามอ่าน (`lib/courses.js`: `listMyCourses`, `saveMyCourse`, `deleteMyCourse` เฉพาะ `student` เจ้าของแถว หนึ่งแถวต่อวิชาในรายการกลางต่อคน เลือกวิชา `inactive` ใหม่ไม่ได้แต่แถวเดิมยังใช้ได้ 50 วิชาต่อคน; Admin อ่านแถวเหล่านี้ไม่ได้) |
| `configChangeAudits` | `category` (`account`, `advisorAssignment`, `systemPolicy`, `threshold`, `courseCatalog`), `action`, `targetId`, `actorId`, `before`, `after`, `at` |
| `notifications` | `recipientId`, `type` (`message_rejected`, `decision_rejected`, `risk`, `syncFailed`), `reason`, `read`, `at` |
| `eligibilityResults/{learnerId}` | `eligible` (โค้ดอ่านอย่างเดียว ยังไม่มีโค้ดที่เขียน ข้อมูลมาจาก seed) |
| `systemPolicy/current` | `syncIntervalMinutes`, `lockDurationMinutes`, `showSenderName`, `maxMissingImportPercent` |
| `riskThresholdRules` | `variable` (`grade`, `attendance`, `assignment`, `trend`), `name`, `threshold` |
| `gradeRecords`, `attendanceRecords`, `assignmentRecords` | `learnerId`, `course`, `period` + `grade` / `rate` / `required`+`submitted`, `syncRunId` |
| `syncRuns` | `outcome`, `startedAt`, `finishedAt`, `counts`, `errors`, `source`, `actorId` |
| `syncState/current` | `status`, `lastSuccessAt`, `lastRunId` |
| `riskAssessments` | `learnerId`, `assessedAt`, `trend`, `atRisk`, `basicOnly`, `findings`, `notified` |
| `recommendations/{assessmentId}` | `learnerId`, `assessmentId`, `text`, `basic` |

### ค่าสถานะ
- `chatMessages.status`: `pending` → `approved` | `rejected` (ตั้งโดย `decideMessage` ครั้งเดียว `decision.outcome` เป็น `approve` | `reject`)
- `users.status`: `active` | `disabled` (ปิดแล้วทำ operation ใดไม่ได้)
- `advisorAssignments.status`: `active` | `ended` (ยุติ/โอนตั้งเป็น `ended` ไม่ลบเอกสาร)
- `syncState.status`: `normal` | `stale` (ซิงก์ล้มเหลวแต่เคยสำเร็จ) | `waiting` (ล้มเหลวและไม่เคยสำเร็จ)
- `syncRuns.outcome`: `success` | `failedWithPrevious` | `failedFirst`
- `riskAssessments.trend`: `insufficient` | `declining` | `improving` | `steady`

### บทบาทใน `users.roles` (array เลือกได้หลายบทบาท)
- `student` ผู้เรียน (บัญชีที่สมัครเองได้บทบาทนี้บทบาทเดียว ผ่าน `registerSelf`): ส่ง/ส่งใหม่ข้อความ (ต้อง `eligibilityResults.eligible` เป็นจริง) ดูสถานการณ์ของตน
- `advisor` ครู/อาจารย์ที่ปรึกษา: ดูเฉพาะผู้เรียนที่มี `advisorAssignments` เป็น `active`
- `lecturer` อาจารย์ผู้ตรวจ: ล็อก/ตัดสิน/ปลดล็อกข้อความ และอ่าน `chatMessages` ตรงได้ตาม Rules
- `admin` ผู้ดูแลระบบ: สิทธิ์ผู้ตรวจเท่ากับ `lecturer` และจัดการบัญชี ความสัมพันธ์ นโยบาย threshold นำเข้าข้อมูล

### ข้อห้าม
- หน้าเว็บห้ามเขียน Firestore ตรง ต้องผ่าน callable function เท่านั้น (Rules ปฏิเสธการเขียนทุกอย่างอยู่แล้ว) และหน้าเว็บอ่าน `users` ตรงไม่ได้ ใช้ `getMyProfile` อ่านโปรไฟล์ตนเอง
- `registerSelf` รับแค่ `name` ห้ามรับ role/status/uid จาก client และห้ามเขียนทับ `users/{uid}` ที่มีอยู่ (สมัครเองได้เฉพาะ `student`) สมัครซ้ำตอบ `{result: "exists"}` ไม่ใช่ error และไม่บันทึก audit; `getMyProfile` ตอบ `not-found` พร้อม `details.reason = "no-account"` เมื่อยังไม่มีบัญชี (not-found ที่ไม่มี reason แปลว่าฟังก์ชันไม่ถูก deploy หน้า login ต้องแสดง "ระบบหลังบ้านยังไม่เปิดใช้งาน" ไม่ใช่การ์ดลงทะเบียน) และ `permission-denied` เมื่อบัญชีถูกปิด
- ปุ่ม/เมนู/รั้วหน้าฝั่งเว็บเป็นแค่ความสะดวก ห้ามถือเป็นการป้องกัน และห้ามเก็บ roles ไว้ใน localStorage/sessionStorage
- ผู้ตรวจห้ามตรวจข้อความที่ตัวเองส่ง: `lockMessage`/`decideMessage` ปฏิเสธ (`permission-denied`) เมื่อ `senderId` ตรงกับผู้เรียก ไม่ว่าถือบทบาทอะไร (`listReviewQueue` ส่ง `ownMessage` ให้หน้าจอปิดปุ่มล็อก)
- `decideMessage` แก้ได้แค่ `status` กับ `decision` ของข้อความ ห้ามแตะ `content`, `senderId`, `senderName`, `sentAt`, `resubmitOfId` (มีเทสต์ใน `chat.test.js` คุมไว้)
- ห้าม commit `web/review-queue/firebase-config.js`, `web/shared/openrouter-config.js` (ไฟล์คีย์เก่าของแบบเดิม ไม่มีโค้ดใช้แล้ว ถ้ายังมีในเครื่องให้ลบและเปลี่ยนคีย์), ไฟล์ `.env`/`.env.*` และ service account key (`.gitignore` ครอบคลุม `firebase-config.js`, `serviceAccount*.json`, `*.json.key` แต่**ยังไม่ครอบคลุม `.env`**)
- รายวิชาที่นักศึกษาเลือก+เกรด (`selfReportedCourses`) ห้าม Admin/advisor/lecturer อ่านหรือแก้ผ่านฟังก์ชันใดเลย (Admin จัดการได้เฉพาะ `courseCatalog`) และ `risk.js` ห้ามอ่านทั้ง `selfReportedCourses` และ `courseCatalog` (เทสต์ใน `courses.test.js` คุมไว้) วิชาในรายการกลางห้ามลบ ทำได้แค่ปิดใช้งาน (`inactive`) รหัสวิชาแก้ไม่ได้ และ `saveMyCourse` ต้องเมิน `name`/`credits` ที่ client ส่งมา (ชื่อ/หน่วยกิตมาจาก `courseCatalog` เสมอ)
- ห้ามแก้ `firebase/firestore.rules` ให้หลวมลง (เช่น ให้ client เขียนได้ หรือให้ `student` อ่าน `chatMessages` ตรง) ต้องผ่าน `functions/test/rules.test.js` และบอกผู้ใช้ก่อนเสมอ
- ห้องแชทรายวิชาไม่ผ่านการอนุมัติก่อนแสดง (ต่างจาก `chatMessages`): ห้ามผ่อน Rules เพื่อทำ realtime listener โดยไม่บอกผู้ใช้ก่อน ห้ามส่งชื่อ/id/รหัสวิชาให้ AI ตรวจข้อความ (ส่งแค่ข้อความ) ห้ามคืน `senderId` ให้ client และเอกสาร spec ใน `docs/` ยังไม่ได้อัปเดตให้ตรงกับโหมดนี้ (NFR-04/NFR-06 และ FR-10..22 เขียนไว้สำหรับแชทที่ต้องอนุมัติ) ควรรัน `/capture-requirement` ก่อนแก้เอกสาร
- ข้อความที่ `rejected` ห้ามแก้ ปิดถาวร ผู้ส่งต้องสร้างข้อความใหม่ผ่าน `resubmitMessage` (ครั้งละหนึ่ง)
- `auditEvents` และ `configChangeAudits` เพิ่มอย่างเดียว ห้ามลบหรือแก้ (เขียนใน transaction เดียวกับการเปลี่ยนข้อมูลเสมอ)

## ภาพรวมระบบที่กำลังวางแผน

เอกสารข้อกำหนด (ไฟล์ Markdown ใน `docs/01-requirements/01-spec/` — อาจมีมากกว่า 1 ไฟล์ตามความต้องการที่ทยอยเพิ่มเข้ามา ให้ดูรายการไฟล์จริงในโฟลเดอร์นี้แทนการอ้างชื่อไฟล์เจาะจง) คือแหล่งอ้างอิงเดียวที่บอกว่าระบบที่กำลังวางแผนคือระบบอะไร มีขอบเขตแค่ไหน และมีบทบาทผู้ใช้แบบใด **ห้ามสมมติโดเมนหรือฟีเจอร์ของระบบจากความจำหรือจากตัวอย่างโปรเจกต์อื่น** ให้เปิดอ่านไฟล์ spec จริงก่อนตอบคำถามเกี่ยวกับภาพรวมระบบเสมอ (ส่วนที่พัฒนาเป็นโค้ดแล้วสรุปไว้ที่หัวข้อ "ระบบ Grade Runway (โค้ด)" ด้านบน แต่ขอบเขตและความต้องการยังต้องยึด spec จริงเสมอ)

กติกาที่คงที่ไม่ว่าโดเมนของระบบจะเป็นอะไร (มาจากรูปแบบของเอกสารทั้งวอลต์ ไม่ใช่จากตัวระบบที่วางแผนอยู่):
- ทุกความต้องการเชิงฟังก์ชัน/ไม่ใช่เชิงฟังก์ชันมีรหัสกำกับ (`FR-xx` / `NFR-xx`) และระดับความสำคัญ (สูง/กลาง/ต่ำ โดย "สูง" คือสิ่งที่ต้องมีใน MVP) — ดูสรุปล่าสุดที่ `docs/01-requirements/backlog.md`
- เอกสารทุกชั้นอ้างอิงกันด้วย `[[wikilink]]` แบบ Obsidian และควรอ้างอิงกลับไปยัง spec ต้นทางเสมอ
- ให้ตรวจสถานะจริงของ spec ก่อนอ้างอิงหรือแก้ไข อย่าเชื่อคำอธิบายภาพรวมระบบที่เคยเขียนไว้ในเอกสารฉบับเก่า (รวมถึงหัวข้อนี้เอง หากมีใครเติมรายละเอียดเจาะจงไว้ในอนาคตแล้วโดเมนถูกเปลี่ยนภายหลัง)

## โครงสร้างพื้นที่เอกสาร (`docs/`)

โปรเจกต์นี้ใช้รูปแบบโฟลเดอร์แบ่งตามขั้นตอน SDLC โดยมีลำดับเลขนำหน้า เมื่อสร้างเอกสารใหม่ ให้ใส่ในโฟลเดอร์ขั้นตอนที่ตรงกัน อย่าสร้างตำแหน่งใหม่เอง:

```
docs/
  00-archived/                    เอกสารที่เลิกใช้/ถูกแทนที่แล้ว
  01-requirements/
    01-spec/                      เอกสารความต้องการทุกฉบับ (1 ไฟล์ต่อ 1 requirement/หัวข้อ ตั้งชื่อแบบ `YYYYMMDD-NN-<slug>.md`) — ดูรายการไฟล์จริงในโฟลเดอร์นี้เสมอ อาจมีมากกว่า 1 ไฟล์
    02-plan/
      release-plan.md              แผนแบ่ง phase/release ก่อนเริ่ม dev จริง (จัดกลุ่ม FR/NFR ตามลำดับที่ควรทำก่อน-หลัง พร้อมเหตุผล)
    03-task/
      {phase-slug}-tasks.md         การแตกงานย่อยระดับ implementation ต่อ phase (อ้างอิง release-plan.md) เขียนแบบไม่ผูก tech stack จนกว่าจะมีการตัดสินใจจริง
    backlog.md                    Backlog รวม FR/NFR ทั้งหมดจากทุกไฟล์ใน 01-spec/ (ตรวจสถานะ/เนื้อหาจริงในไฟล์ก่อนอ้างอิง)
  02-design/
    01-prototypes/<date>-<n>-<version>/   โฟลเดอร์ Prototype แบบมีวันที่และเวอร์ชัน (HTML mockup, prototype.md)
    02-technical/
      architecture.md              สถาปัตยกรรมระดับ logical/conceptual (component, data flow) — ไม่ผูก tech stack จนกว่า technology-stack.md จะถูกตัดสินใจ
      api-spec.md                  สัญญา API เชิง logical (resource/operation/request-response) ไม่ผูก framework
      db-spec.md                   โมเดลข้อมูลเชิง logical (entity/attribute/ความสัมพันธ์) ไม่ผูก database engine
      detailed-design/{feature-slug}.md   การออกแบบระดับ component ต่อฟีเจอร์ อ้างอิง api-spec.md/db-spec.md
      nfr-review.md                ตรวจสอบว่าการออกแบบ (architecture/api-spec/db-spec/detailed-design) รองรับทุก NFR ใน backlog หรือไม่
      technology-stack.md          ยังไม่ตัดสินใจ — รอจนกว่าจะเริ่มพัฒนาจริง
    feature-list.md
    user-journey.md
    DESIGN.md                     Design System หลัก (สี, ตัวอักษร, ระยะห่าง, องค์ประกอบ UI) — อ้างอิงก่อนทำ Prototype ใน 01-prototypes/
  03-testing/
    01-test-plan/
      acceptance-criteria.md      เกณฑ์ยอมรับ (Given-When-Then) ต่อ FR/NFR จัดกลุ่มตาม feature-list
      test-plan.md                 ภาพรวมกลยุทธ์ทดสอบ 1 ไฟล์ต่อโปรเจกต์ (scope, ประเภทการทดสอบ, environment, entry/exit criteria)
      test-cases/{feature-slug}.md Test case แบบ step-by-step ต่อฟีเจอร์ อ้างอิง acceptance-criteria.md
    02-test-result/                ผลการรันทดสอบจริง — ยังไม่มีเอกสาร/agent ดูแล เพราะโปรเจกต์ยังไม่มีซอร์สโค้ดให้ทดสอบจริง
  04-retrospectives/
  05-log/
  .obsidian/                      Vault นี้เปิด/แก้ไขด้วย Obsidian — Markdown + wikilink คือรูปแบบหลักของพื้นที่นี้เช่นกัน
```

ไฟล์ในโฟลเดอร์ที่มีวันที่ (เช่น prototypes) ใช้รูปแบบชื่อ `YYYYMMDD-NN-<slug>` ให้คงรูปแบบนี้ต่อไปเมื่อสร้างไฟล์ใหม่ที่มีวันที่กำกับ เพื่อให้เรียงตามลำดับเวลาได้ถูกต้อง

เนื่องจาก `docs/` เป็น Obsidian vault เมื่อเพิ่มเนื้อหาใหม่ ควรใช้การอ้างอิงข้ามเอกสารแบบ `[[wikilink]]` (ไม่มีไฟล์ `index.md` ต่อโฟลเดอร์ ให้ลิงก์ไปไฟล์จริง เช่น `[[../backlog|Backlog]]`)

### ข้อตกลงที่ใช้จริงในเอกสารที่มีอยู่แล้ว (ตรวจจากไฟล์ใน `docs/` ล่าสุด)
- รหัส `FR-xx`/`NFR-xx` เป็นเลขสองหลักและ**ต่อเนื่องข้ามทุกไฟล์ spec** (ไม่เริ่มนับใหม่ต่อไฟล์) เมื่อนำเข้า spec ที่มีรหัสของตัวเอง ให้แปลงรหัสต่อจากเลขสูงสุดใน `backlog.md` แล้วระบุ mapping ใน log
- ระดับความสำคัญใน spec/backlog ใช้ สูง/กลาง/ต่ำ (แปลงจาก Must/Should/Could ของต้นฉบับ) ถ้าต้นฉบับไม่ระบุระดับของ NFR ให้เสนอเองและหมายเหตุว่า "รอผู้ใช้ยืนยัน"
- `backlog.md` จัดตารางตามระดับ (สูง/กลาง/ต่ำ) คอลัมน์ รหัส / หัวข้อ / เอกสารอ้างอิง (wikilink พร้อมหัวข้อ) / สถานะ
- Log รายวันอยู่ที่ `docs/05-log/YYYYMMDD-log.md` ตามวันที่ทำงานจริง

## เครื่องมืออัตโนมัติดูแลความสอดคล้องของเอกสาร (agents & skills)

โปรเจกต์นี้มี custom agents ใน `.claude/agents/` และ skills ใน `.claude/skills/` สำหรับสร้าง/ตรวจสอบความสอดคล้องของเอกสารแต่ละชั้นให้ตรงกับชั้นก่อนหน้าเสมอ ตามลำดับ: spec → `backlog.md` → `feature-list.md`/`user-journey.md` → แตกแขนงขนานกัน 3 สาย (technical spec ใน `02-technical/`, test plan ใน `03-testing/`, prototype ใน `01-prototypes/`) → phase plan ใน `01-requirements/02-plan/`+`03-task/` เมื่อผู้ใช้ขอให้ทำงานที่ตรงกับหน้าที่ของ skill ใดอยู่แล้ว **ให้เรียกใช้ skill/agent นั้นแทนการแก้ไฟล์เอกสารตรงๆ เอง** เพื่อให้การตรวจสอบ cross-file consistency และการบันทึกสรุปงานลง `docs/05-log/{YYYYMMDD}-log.md` เป็นไปตามรูปแบบเดิมของโปรเจกต์

จุดเริ่มต้นที่ใช้บ่อย:
- `/capture-requirement` — แปลง requirement ดิบจากผู้ใช้เป็นเอกสาร spec ใหม่/แก้ไขของเดิม พร้อมอัปเดต backlog
- `/audit-backlog`, `/sync-feature-journey`, `/sync-technical-spec` (รวม architecture → api-spec/db-spec → detailed-design → nfr-review), `/sync-test-plan`, `/sync-phase-plan`, `/build-prototype` — ตรวจสอบและ sync เอกสารแต่ละชั้นให้ตรงกับชั้นก่อนหน้า
- `/run-requirements-phase`, `/run-technical-phase`, `/run-prototype-phase` — รวมหลายขั้นตอนที่เกี่ยวข้องกันไว้ในคำสั่งเดียว
- `/audit-pipeline` — ตรวจสอบความสอดคล้องทั้งสายงานตั้งแต่ spec ถึงปลายทางในคำสั่งเดียว

## แนวทางการทำงานในโปรเจกต์นี้ตอนนี้

- ให้ยึดเอกสารทั้งหมดใน `docs/01-requirements/01-spec/` (ไม่ใช่ไฟล์ใดไฟล์หนึ่งโดยเฉพาะ) เป็นแหล่งอ้างอิงหลักของความต้องการเชิงฟังก์ชัน/ไม่ใช่เชิงฟังก์ชัน (รหัส FR-xx / NFR-xx) — ใช้รหัสเหล่านี้อ้างอิงเมื่อพูดคุยหรือวางแผนฟีเจอร์ และให้ตรวจ `docs/01-requirements/backlog.md` เพื่อดูสรุป FR/NFR ล่าสุดทั้งหมดก่อนเสมอ
- เอกสารออกแบบเชิงเทคนิคใน `docs/02-design/02-technical/` (`architecture.md`, `api-spec.md`, `db-spec.md`, `technology-stack.md` และไฟล์ใน `detailed-design/`) หากยังไม่มีไฟล์หรือยังว่างเปล่า หากถูกขอให้ช่วยออกแบบระบบ ให้สร้าง/เติมเนื้อหาลงในไฟล์เหล่านี้ตามตำแหน่งที่ระบุไว้ในโครงสร้างด้านบน ไม่ควรสร้างเอกสารคู่ขนานแยกที่อื่น
- `docs/02-design/DESIGN.md` คือแหล่งอ้างอิงหลัก (single source of truth) ของ Design System เชิงภาพ (สี, ตัวอักษร, ระยะห่าง, องค์ประกอบ UI, accessibility) — เมื่อสร้างหรือแก้ไข Prototype ใดๆ ใน `01-prototypes/` ให้ยึด token และกติกาใน `DESIGN.md` เสมอ ห้ามกำหนดสี/สไตล์ใหม่นอกเอกสารนี้โดยไม่จำเป็น หากพบว่า Design System ต้องเปลี่ยน ให้แก้ที่ `DESIGN.md` ก่อน แล้วค่อยสะท้อนไปยัง Prototype
- เมื่อเพิ่มคำสั่ง build/lint หรือเปลี่ยนโครงสร้างโค้ด ให้อัปเดตหัวข้อ "คำสั่งที่ใช้บ่อย" และ "สถาปัตยกรรมโค้ด" ด้านบน
