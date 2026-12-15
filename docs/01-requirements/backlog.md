# Backlog

รวม FR/NFR ทั้งหมดจากเอกสารใน `01-spec/` (สูง = ต้องมีใน MVP)

## ระดับความสำคัญ: สูง

| รหัส | หัวข้อ | เอกสารอ้างอิง | สถานะ |
|------|--------|---------------|-------|
| FR-01 | ดึงข้อมูลจากระบบเดิม (LMS/ทะเบียน) ผ่าน API | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-02 | คำนวณแนวโน้มผลการเรียน | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-03 | ประเมินความเสี่ยงหลายตัวแปรด้วยกฎ threshold | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-04 | แจ้งเตือนความเสี่ยง (in-app + อีเมล) | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-05 | คำแนะนำการเรียนเฉพาะบุคคล | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-08 | ผู้ดูแลระบบตั้งค่า threshold | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| NFR-01 | ความเป็นส่วนตัว (PDPA, จำกัดการมองเห็นตามบทบาท) | [[20261014-01-student-risk-alert#5. Non-functional Requirements]] | Backlog |
| NFR-02 | ความสามารถอธิบายได้ของการแจ้งเตือน | [[20261014-01-student-risk-alert#5. Non-functional Requirements]] | Backlog |
| FR-10 | ส่งข้อความแนะนำแนวทางการเรียน (เฉพาะผู้ผ่านเกณฑ์) | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-11 | ข้อความเข้าสถานะรออนุมัติ ผู้รับไม่เห็นจนกว่าอนุมัติ | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-12 | ผู้ตรวจระบุเชิงลบ/ไม่เชิงลบก่อนอนุมัติ | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-13 | อาจารย์/admin อนุมัติหรือปฏิเสธข้อความ (สิทธิ์เท่ากัน) | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-14 | ผู้ตรวจตัดสินข้อความเชิงลบ (ไม่ปฏิเสธอัตโนมัติ) | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-15 | ปฏิเสธพร้อมเหตุผลและแจ้งผู้ส่ง | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-16 | ตรวจสิทธิ์ผู้ส่งตามเกณฑ์ผู้ผ่านเกณฑ์ | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-20 | ส่งข้อความเข้าห้องรวม ทุกคนเห็นเมื่ออนุมัติ | [[20261016-02-peer-chat-recipients-lock-resubmit#4. Functional Requirements]] | Backlog |
| FR-24 | ปฏิเสธคำตัดสินเมื่อผู้ตัดสินไม่ได้ถือล็อกที่ยังใช้ได้ (ล็อกหมดอายุ/ปลดด้วยมือ/ผู้อื่นล็อกต่อ) แจ้งผู้ตรวจ ข้อความกลับเข้าคิว (ระดับรอผู้ใช้ยืนยัน; ขยายขอบเขต 2026-10-16) | [[20261016-03-first-sync-failure-and-expired-lock-decision#4. Functional Requirements]] | Backlog |
| FR-25 | จัดการบัญชีผู้ใช้และบทบาท (นำเข้าจากระบบเดิม + Admin จัดการ + สมัครเองเฉพาะบทบาท student; แก้ 2026-10-27) (ผู้ใช้ยืนยันระดับแล้ว 2026-10-17) | [[20261017-01-user-role-advisor-eligibility-management#4. Functional Requirements]] | Backlog |
| FR-27 | นิยามและประเมินเกณฑ์ "ผู้ผ่านเกณฑ์" (Admin ตั้งเกณฑ์ ใช้ตัดสิทธิ์ FR-16) (ผู้ใช้ยืนยันระดับแล้ว 2026-10-17) | [[20261017-01-user-role-advisor-eligibility-management#4. Functional Requirements]] | Backlog |
| NFR-04 | ความปลอดภัยของเนื้อหา (ผู้รับไม่เห็นข้อความที่ยังไม่อนุมัติ/ถูกปฏิเสธ) | [[20261014-02-peer-advice-chat#5. Non-functional Requirements]] | Backlog |
| NFR-05 | ความรับผิดชอบ/audit trail ของการตรวจข้อความ | [[20261014-02-peer-advice-chat#5. Non-functional Requirements]] | Backlog |
| NFR-09 | ความปลอดภัยของคีย์บริการ AI ภายนอก (คีย์ไม่ถึงเบราว์เซอร์ เรียกผ่านหลังบ้าน จำกัดอัตรา 10 ครั้งต่อนักศึกษาต่อวัน วันตามเวลา Asia/Bangkok นับเฉพาะครั้งที่ได้แผนกลับมาใช้ได้; คีย์ฝั่งเบราว์เซอร์ยอมรับเฉพาะ dev/emulator บน Hosting จริงต้องไม่มีคีย์; เป็นไปตามแล้ว 2026-12-16: การเรียก AI ทั้งหมดอยู่ที่ Cloud Function `functions/lib/ai-gateway.js` (callable `askRunwayCoach`, `analyzeNegative`, `summarizeMessage`) คีย์เก็บใน Secret Manager ชื่อ `OPENROUTER_API_KEY` ผูกเฉพาะสามฟังก์ชันนี้ (emulator ใช้ `functions/.secret.local`) `setGlobalOptions` maxInstances 5 และ `web/` ไม่มีคีย์ ไม่ใช้ `openrouter-config.js` อีก) (เพิ่ม 2026-12-15) | [[20261215-01-runway-simulator-and-coach#5. Non-functional Requirements]] | Backlog |

## ระดับความสำคัญ: กลาง

| รหัส | หัวข้อ | เอกสารอ้างอิง | สถานะ |
|------|--------|---------------|-------|
| FR-06 | แดชบอร์ดสถานการณ์การเรียนสำหรับผู้เรียน | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-07 | มุมมองครู/อาจารย์ที่ปรึกษา | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| NFR-03 | ความทันสมัยของข้อมูล (ความถี่ซิงก์ยังไม่กำหนด) | [[20261014-01-student-risk-alert#5. Non-functional Requirements]] | Backlog |
| FR-18 | กันตรวจซ้ำระหว่างผู้ตรวจ | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-19 | จัดการซิงก์ล้มเหลว (ใช้ข้อมูลล่าสุด + แจ้ง admin + ป้ายข้อมูลไม่ทันสมัย) | [[20261016-01-sync-failure-handling#4. Functional Requirements]] | Backlog |
| FR-23 | ซิงก์ครั้งแรกล้มเหลวโดยไม่มีข้อมูลเดิม (ไม่ประเมินความเสี่ยง แจ้ง admin ป้ายรอข้อมูล) (ระดับรอผู้ใช้ยืนยัน) | [[20261016-03-first-sync-failure-and-expired-lock-decision#4. Functional Requirements]] | Backlog |
| FR-21 | ปลดล็อกข้อความที่ผู้ตรวจค้าง (อัตโนมัติ + อาจารย์/admin ด้วยมือ) | [[20261016-02-peer-chat-recipients-lock-resubmit#4. Functional Requirements]] | Backlog |
| FR-22 | ส่งข้อความใหม่หลังถูกปฏิเสธ (ข้อความเดิมปิดถาวร เก็บความสัมพันธ์ใน audit trail; ส่งใหม่ได้ครั้งละหนึ่ง) | [[20261016-02-peer-chat-recipients-lock-resubmit#4. Functional Requirements]] | Backlog |
| NFR-06 | ความเป็นส่วนตัว (การแสดงชื่อผู้ส่ง ยังไม่กำหนด) | [[20261014-02-peer-advice-chat#5. Non-functional Requirements]] | Backlog |
| FR-26 | จัดการความสัมพันธ์ครู/อาจารย์ที่ปรึกษากับผู้เรียนในความดูแล (ผู้ใช้ยืนยันระดับแล้ว 2026-10-17) | [[20261017-01-user-role-advisor-eligibility-management#4. Functional Requirements]] | Backlog |
| FR-28 | สมัครบัญชีด้วยตนเอง (อีเมล/รหัสผ่าน; ได้บทบาท student เท่านั้น; ห้ามเขียนทับบัญชีเดิม) (งานรายวิชา ส่วน C; ผู้ใช้ยืนยันระดับแล้ว 2026-10-28) | [[20261027-01-self-registration-and-login#4. Functional Requirements]] | Backlog |
| FR-29 | เข้าสู่ระบบและพาไปหน้าตามบทบาท (admin → lecturer → อื่นๆ) (ผู้ใช้ยืนยันระดับแล้ว 2026-10-28) | [[20261027-01-self-registration-and-login#4. Functional Requirements]] | Backlog |
| FR-30 | ออกจากระบบทุกหน้า และไม่ล็อกอินให้เด้งไปหน้า login (ผู้ใช้ยืนยันระดับแล้ว 2026-10-28) | [[20261027-01-self-registration-and-login#4. Functional Requirements]] | Backlog |
| FR-31 | รายการที่สร้างใหม่บันทึก uid ของผู้สร้าง (ผู้ใช้ยืนยันระดับแล้ว 2026-10-28) | [[20261027-01-self-registration-and-login#4. Functional Requirements]] | Backlog |
| NFR-07 | audit trail การเปลี่ยนบัญชี/บทบาท/การสมัครเอง (เพิ่ม 2026-10-27)/ความสัมพันธ์/เกณฑ์ผ่านเกณฑ์/ค่าตั้งการเชื่อมต่อ/นโยบายระบบ/threshold ความเสี่ยง (FR-08) (ผู้ใช้ยืนยันระดับแล้ว 2026-10-17) | [[20261017-01-user-role-advisor-eligibility-management#5. Non-functional Requirements]] | Backlog |
| FR-37 | Admin จัดการรายการวิชากลาง (รหัสวิชาไม่ซ้ำแก้ไม่ได้ ชื่อ หน่วยกิต เพิ่ม/แก้/ปิด-เปิดใช้งาน ลบไม่ได้ ไม่เกิน 2000 วิชา audit ทุกการเปลี่ยน) (เพิ่ม 2026-12-15 ผู้ใช้ยืนยันระดับแล้ว 2026-12-15) | [[20261215-01-runway-simulator-and-coach#4. Functional Requirements]] | Backlog |
| FR-32 | นักศึกษาเลือกรายวิชาของตนจากรายการวิชากลาง กรอกเกรด (ข้อมูลกรอกเอง แยกจากข้อมูลซิงก์ ห้ามใช้ประเมินความเสี่ยง เลือกซ้ำไม่ได้ ไม่เกิน 50 วิชา ห้ามแสดงต่อครู/ผู้ตรวจ/Admin) (เพิ่ม 2026-12-15; แก้ 2026-12-15 ให้เลือกจากรายการกลางตาม FR-37) | [[20261215-01-runway-simulator-and-coach#4. Functional Requirements]] | Backlog |
| FR-33 | จำลองเกรดที่ตั้งเป้า (Runway Simulator) (เพิ่ม 2026-12-15) | [[20261215-01-runway-simulator-and-coach#4. Functional Requirements]] | Backlog |
| NFR-08 | ความเป็นส่วนตัวของข้อมูลที่ส่งบริการ AI ภายนอก (ส่งขั้นต่ำ ไม่ระบุตัวบุคคล ให้ผู้ใช้เห็นก่อนส่ง) (เพิ่ม 2026-12-15) | [[20261215-01-runway-simulator-and-coach#5. Non-functional Requirements]] | Backlog |
| FR-35 | นำเข้าข้อมูลการเรียนจากไฟล์ JSON/CSV ผ่านหน้า Admin (จับคู่ learnerId/อีเมล) (เพิ่ม 2026-12-15 ระดับรอผู้ใช้ยืนยัน) | [[20261215-02-learning-data-file-import#4. Functional Requirements]] | Backlog |
| FR-36 | ตรวจไฟล์ก่อนบันทึกและปฏิเสธทั้งรอบเมื่อข้อมูลผิด (เพิ่ม 2026-12-15 ระดับรอผู้ใช้ยืนยัน) | [[20261215-02-learning-data-file-import#4. Functional Requirements]] | Backlog |

## ระดับความสำคัญ: ต่ำ

| รหัส | หัวข้อ | เอกสารอ้างอิง | สถานะ |
|------|--------|---------------|-------|
| FR-09 | เก็บประวัติการแจ้งเตือนและคำแนะนำ | [[20261014-01-student-risk-alert#4. Functional Requirements]] | Backlog |
| FR-17 | AI ช่วยวิเคราะห์เชิงลบ/ไม่เชิงลบ (ผู้ตรวจยืนยัน) (ย้ายไป backend แล้ว 2026-12-16: callable `analyzeNegative`/`summarizeMessage` ใช้ได้เฉพาะ lecturer/admin ที่ active ส่งเฉพาะเนื้อหาข้อความ + ข้อความเดิมและเหตุผลที่ถูกปฏิเสธถ้าส่งใหม่; `saveAiSummary`/`aiLog` เหมือนเดิม; ยังไม่มีเพดานตัวเลข) | [[20261014-02-peer-advice-chat#4. Functional Requirements]] | Backlog |
| FR-34 | ขอแผนการเรียนจาก AI (Runway Coach) (เพิ่ม 2026-12-15; เพดาน 10 ครั้งต่อวันตาม NFR-09 ไม่นับครั้งที่ AI ล้มเหลว ตรวจ stale ก่อนเพดาน; ย้ายไป backend แล้ว 2026-12-16: callable `askRunwayCoach` สร้างข้อมูลที่ส่ง AI เองจาก `selfReportedCourses` + `courseCatalog` + เกณฑ์เกรด คำนวณด้วย `simulate()` ตัวเดียวกับหน้าเว็บ client ส่งแค่เกรดที่ตั้งเป้า (courseId → คะแนน) กับ `lang`; ERR-PLAN-STALE = `failed-precondition` reason `plan-stale` ตรวจก่อนเพดาน; เพดาน 10 ครั้งต่อนักศึกษาต่อวัน Asia/Bangkok นับเฉพาะครั้งได้แผนใช้ได้ ตัวนับที่ `aiUsage/{uid}` {coachDay, coachCount}; ERR-RATE-LIMITED = `resource-exhausted` reason `rate-limited`; ERR-AI-UNAVAILABLE = `unavailable`) | [[20261215-01-runway-simulator-and-coach#4. Functional Requirements]] | Backlog |

## Sprint 2: งานเทคนิคที่ยังไม่มี spec

งานด้านล่างยังไม่มีรหัส FR/NFR และไม่มีไฟล์ใน `01-spec/` (เป็นหนี้ทางเทคนิคจากปุ่ม AI ช่วยวิเคราะห์/สรุปของ FR-17) ถ้าจะทำจริงควรผ่าน /capture-requirement เพื่อให้ได้รหัสและ spec (งานเดียวในหัวข้อนี้ คือของ NFR-09 ทำเสร็จแล้ว 2026-12-16)

### ความสำคัญ: สูง

| รหัส | หัวข้อ | เอกสารอ้างอิง | สถานะ |
|------|--------|---------------|-------|
| (งานเทคนิคของ NFR-09) | ย้ายคีย์ AI ไปไว้ฝั่งที่ผู้ใช้แตะไม่ได้ — ให้ Cloud Function เรียก OpenRouter และเก็บคีย์ใน Secret Manager (`OPENROUTER_API_KEY`) พร้อมจำกัดขอแผน AI ไม่เกิน 10 ครั้งต่อนักศึกษาต่อวัน (วันปฏิทิน Asia/Bangkok นับเฉพาะครั้งที่ได้แผนกลับมา ไม่นับครั้งที่ล้มเหลว/หมดเวลา ตรวจ stale ก่อนตรวจเพดาน) ทำเสร็จแล้ว 2026-12-16 (deploy แล้ว; ลบ `openrouter-config.example.js` และ `web/ai-test` แล้ว) | โค้ด: `functions/lib/ai-gateway.js` | Done |

## งานค้างที่ยังไม่แก้ (บันทึก 2026-12-15 ไม่มีรหัส FR/NFR)

| หัวข้อ | รายละเอียด | สถานะ |
|--------|-----------|-------|
| UI: ปุ่มออกจากระบบล้นจอ | ปุ่มออกจากระบบใน header ล้นจอที่ความกว้าง 400px เมื่อใช้ภาษาไทย เกิดทุกหน้า | Backlog |
| e2e ล้าสมัย | e2e `1-auth-guard`, `2-student-chat`, `3-review-decision` ล้าสมัยตั้งแต่ก่อนงาน Runway (หน้าเปลี่ยนเป็นระบบแท็บและภาษาเริ่มต้นเป็นอังกฤษ) ต้องอัปเดตภายหลัง | Backlog |
| รองรับสองภาษา EN/TH (ยังไม่มีรหัส) | ยังไม่มีรหัส FR/NFR รองรับการสองภาษา EN/TH — โค้ดมีแล้ว (ภาษาเริ่มต้นอังกฤษ สลับเป็นไทยได้ ข้อความที่แสดงอยู่เปลี่ยนทันที เก็บเฉพาะค่าภาษาใน localStorage ไม่เก็บ roles; ข้อความ error จาก Backend แปลตอนแสดงผล) รอผู้ใช้ตัดสินว่าจะออกเป็น NFR/FR หรือไม่ | Backlog |
| เพดานการเรียก AI ของผู้ตรวจ (FR-17) | แยกจากเพดาน FR-34 (NFR-09) ผู้ใช้ตัดสิน 2026-12-15 ว่ายังไม่กำหนดตัวเลข เป็นคำถามเปิดเรื่องตัวเลข ถ้าจะกำหนดให้ผ่าน /capture-requirement | Backlog |
