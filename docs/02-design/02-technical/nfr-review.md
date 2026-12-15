# NFR Review

ผลตรวจว่าการออกแบบเชิงเทคนิครองรับ NFR ทุกตัวใน [[../../01-requirements/backlog|Backlog]] (NFR-01..NFR-09) หรือไม่ เทียบกับ [[architecture]], [[api-spec]] (OP-01..OP-58), [[db-spec]] และ 32 ไฟล์ใน `detailed-design/` ตรวจซ้ำรอบ 8 เมื่อ 2026-12-16 หลังการเรียก AI ย้ายมาที่ AI Gateway ฝั่ง Backend (NFR-09 เป็นไปตามแล้ว) และเอกสารทั้งสามชั้นปรับตามระบบที่ใช้งานจริง เอกสารนี้ตรวจและรายงานอย่างเดียว ไม่ได้แก้เอกสารเชิงเทคนิคใดๆ และไม่ระบุ technology

หลักการจัดสถานะ: แยก 2 มิติ (1) "รองรับในการออกแบบ" ตามเอกสาร (2) "บังคับใช้ในระบบจริง" ซึ่งอาศัยสถานะที่เอกสารและ Backlog ระบุเอง ไม่ได้ตรวจซอร์สโค้ดรอบนี้ ใช้แยกเฉพาะ NFR-09 และ NFR-08 ที่เอกสารระบุสถานะจริงไว้

## 1. ตารางสรุป

| รหัส NFR | คำอธิบายสั้น | สถานะ | เอกสาร/ส่วนที่พบ | สิ่งที่ยังขาด | แนะนำให้รันต่อ |
|----------|--------------|-------|--------------------|----------------|-----------------|
| NFR-01 | ความเป็นส่วนตัว (PDPA, จำกัดการมองเห็นตามบทบาท) | รองรับบางส่วน (เหมือนรอบ 7) | [[architecture#5. NFR Mapping\|architecture NFR Mapping]], [[api-spec#1. กติกากลางของทุก Operation\|api-spec กติกากลาง]], OP-09..OP-12, OP-28..OP-45, OP-46..OP-49 (นักศึกษาเจ้าของข้อมูลเท่านั้น), OP-54..OP-56, [[db-spec#3.23 SelfReportedCourse (รายวิชาที่นักศึกษากรอกเอง)\|SelfReportedCourse]], [[db-spec#3.25 CourseCatalogItem (รายการวิชากลาง)\|CourseCatalogItem]], [[detailed-design/course-catalog]], [[detailed-design/runway-simulator]], [[detailed-design/data-privacy]], [[detailed-design/learning-data-file-import]], [[detailed-design/self-registration-and-login]] | การจำกัดการมองเห็นตามบทบาทออกแบบครบทุกชั้น ส่วนที่ขาดคือนโยบาย PDPA ที่ต้องยืนยันและระยะเวลาเก็บข้อมูล (ไม่มี attribute วันหมดอายุ) ซึ่ง spec ยังเป็นคำถามเปิด ไม่ใช่ช่องว่างของเอกสารเทคนิค ข้อสังเกตเดิม: OP-48/OP-49 ตอบ ERR-FORBIDDEN เมื่อไม่ใช่เจ้าของแถว ทำให้ผู้ไม่ใช่เจ้าของแยกได้ว่ารหัสแถวมีอยู่ (รั่วระดับต่ำ ไม่ใช่ข้อมูลเกรด) | `capture-requirement` ให้ผู้ใช้ตอบนโยบาย PDPA/ระยะเวลาเก็บ แล้ว `sync-architecture` และ `sync-api-db` (ไม่เดาเอง) ส่วนข้อสังเกต ERR-FORBIDDEN/ERR-NOT-FOUND ให้ผู้ใช้ตัดสินว่าจะยอมรับหรือไม่ |
| NFR-02 | อธิบายได้ว่าเข้าเงื่อนไขใด | รองรับแล้ว | [[architecture#5. NFR Mapping\|NFR Mapping]], [[api-spec#OP-07 ประเมินความเสี่ยงผู้เรียน\|OP-07]], OP-08, OP-09, OP-12, [[db-spec#3.11 RiskFinding (เงื่อนไขที่เข้า — เหตุผลของผู้เรียน)\|RiskFinding]], [[detailed-design/risk-assessment]], [[detailed-design/threshold-config]] | ไม่มี | ไม่ต้อง |
| NFR-03 | ความทันสมัยของข้อมูล (ความถี่ซิงก์ยังไม่กำหนด) | รองรับแล้ว | [[architecture#5. NFR Mapping\|NFR Mapping]], [[db-spec#3.5 SystemPolicy (นโยบายระบบที่ตั้งค่าได้)\|SystemPolicy.ความถี่รอบซิงก์]], OP-02, OP-43, OP-06, OP-05, [[db-spec#3.8 SyncState (สถานะข้อมูลปัจจุบัน)\|SyncState]], [[detailed-design/data-sync]], [[detailed-design/learning-data-file-import]] | ไม่มี (ข้อสังเกตเดิมยังเปิด: OP-52 กับ OP-06 ไม่ระบุการกันรอบซ้อนกัน ดูข้อ 2.3) | ไม่ต้องสำหรับสถานะ (ข้อ 2.3 ที่ `sync-api-db`) |
| NFR-04 | ผู้รับไม่เห็นข้อความที่ยังไม่อนุมัติ/ถูกปฏิเสธ | รองรับแล้ว | [[architecture#5. NFR Mapping\|NFR Mapping]], architecture 4.5-4.7, [[api-spec#OP-18 อ่านห้องรวม\|OP-18]], OP-20, OP-22, [[db-spec#3.15 ChatMessage (ข้อความในห้องรวม)\|ChatMessage]], [[db-spec#3.16 ReviewLock (ล็อกข้อความระหว่างตรวจ พร้อม lock token)\|ReviewLock]], [[detailed-design/shared-room-visibility]], [[detailed-design/duplicate-review-lock]], [[detailed-design/reject-decision-without-valid-lock]] | ไม่มี | ไม่ต้อง |
| NFR-05 | audit trail ของการตรวจข้อความ | รองรับแล้ว | [[architecture#5. NFR Mapping\|NFR Mapping]], OP-20, OP-22, OP-24..OP-26, OP-58 (บันทึกสรุป AI เขียน AuditEvent ในหน่วยเดียวกับสรุปและล็อก AI), [[db-spec#3.19 AuditEvent (ประวัติการตรวจ แบบเพิ่มอย่างเดียว)\|AuditEvent]], [[detailed-design/review-audit-trail]], [[detailed-design/reject-decision-without-valid-lock]], [[detailed-design/ai-negativity-assist]] | ไม่มี | ไม่ต้อง |
| NFR-06 | การแสดงชื่อผู้ส่ง (ยังไม่กำหนด) | รองรับแล้ว | [[architecture#5. NFR Mapping\|NFR Mapping]], SystemPolicy.นโยบายแสดงชื่อผู้ส่ง, OP-02, OP-18, OP-43, [[detailed-design/sender-identity-display]], [[detailed-design/shared-room-visibility]] | ไม่มี | ไม่ต้อง |
| NFR-07 | audit trail การเปลี่ยนบัญชี/บทบาท/ความสัมพันธ์/เกณฑ์/ค่าตั้ง/นโยบาย/threshold (รวมรายวิชากรอกเอง/รายการวิชากลาง) | รองรับบางส่วน (ข้อแลกเปลี่ยนที่ตัดสินแล้ว เหมือนรอบ 7) | [[architecture#5. NFR Mapping\|แถว NFR-07]], Audit Recorder, OP-01..OP-03, OP-27, OP-29..OP-37, OP-44, OP-47..OP-49, OP-52, OP-55, OP-56, [[api-spec#OP-41 ดูประวัติการเปลี่ยนบัญชี บทบาท ความสัมพันธ์ เกณฑ์ ค่าตั้งการเชื่อมต่อ นโยบายระบบ และ threshold\|OP-41]], [[db-spec#3.22 ConfigChangeAudit (ประวัติการเปลี่ยนบัญชี บทบาท ความสัมพันธ์ และเกณฑ์ แบบเพิ่มอย่างเดียว)\|ConfigChangeAudit]], [[detailed-design/config-change-audit]], [[detailed-design/course-catalog]], [[detailed-design/runway-simulator]] | audit หมวดรายวิชากรอกเอง (OP-47..OP-49) บันทึกค่าก่อน-หลังครบ แต่ไม่มีบทบาทใดอ่านผ่านระบบ (ตั้งใจ เพื่อไม่ให้ Admin เห็นเกรดนักศึกษา ตาม NFR-01) หมวดรายการวิชากลางครบและ Admin อ่านที่ OP-41 ได้ | `capture-requirement` เฉพาะถ้าผู้ใช้ต้องการให้มีผู้อ่านหมวดนี้ ไม่ต้องรันชั้นเทคนิคสำหรับสถานะปัจจุบัน |
| NFR-08 | ความเป็นส่วนตัวของข้อมูลที่ส่งบริการ AI ภายนอก (ส่งขั้นต่ำ ไม่ระบุตัวบุคคล ให้ผู้ใช้เห็นก่อนส่ง) | รองรับแล้ว (ทั้งการออกแบบและระบบที่ใช้งานจริง) | [[architecture#5. NFR Mapping\|NFR Mapping]], architecture 4.11/4.13, [[api-spec#OP-50 (ไม่ใช่ operation ของ Backend) ช่อง "ดูข้อมูลที่จะส่งให้ AI"\|OP-50]] (ไม่มี operation ฝั่ง Backend ช่องดูข้อมูลประกอบที่หน้าเว็บด้วยฟังก์ชันประกอบตัวเดียวกับ Backend ไม่มีรหัสผู้ใช้/ชื่อ/อีเมล), OP-51 (Backend ประกอบข้อมูลส่งออกเองจากรายการ field ที่อนุญาต รับจาก Client แค่เกรดเป้าหมายต่อรหัสแถวกับภาษา ตรวจ ERR-PLAN-STALE จากเนื้อหาที่ส่ง), OP-21/OP-57 (ส่งเฉพาะเนื้อหาข้อความและเหตุผลเดิม ไม่มีชื่อ/รหัสผู้ส่ง), api-spec 11.2, [[db-spec#3.25 CourseCatalogItem (รายการวิชากลาง)\|CourseCatalogItem]], [[detailed-design/runway-coach]], [[detailed-design/course-catalog]], [[detailed-design/ai-negativity-assist]], [[detailed-design/data-privacy]], [[detailed-design/ai-key-security]] | ไม่มีช่องว่างสาระ ข้อสังเกตรอบ 7 เรื่องลำดับ ERR-PLAN-STALE กับ ERR-RATE-LIMITED **ปิดแล้ว**: api-spec OP-51, architecture 4.11 และ [[detailed-design/runway-coach]] ตรงกันที่ สิทธิ์ > รูปแบบ > ERR-PLAN-STALE > ข้อมูลพอ > เพดาน > เรียก AI > นับเฉพาะแผนที่ใช้ได้ (stale ตรวจก่อนเพดาน ไม่นับโควตา) ข้อสังเกตเล็ก: ช่อง "ดูข้อมูลที่จะส่ง" ประกอบที่หน้าเว็บ ไม่ใช่ที่ Backend จึงอาศัยฟังก์ชันประกอบซอร์สเดียวกัน ส่วนข้อมูลที่ส่งออกจริง Backend ประกอบซ้ำเองไม่เชื่อ Client | ไม่ต้อง |
| NFR-09 | ความปลอดภัยของคีย์บริการ AI ภายนอก (คีย์ไม่ถึงเบราว์เซอร์ เรียกผ่านหลังบ้านหลังยืนยันตัวตน จำกัดอัตราต่อผู้ใช้) | รองรับแล้ว (ทั้งการออกแบบและระบบที่ใช้งานจริง เป็นไปตามแล้ว ณ 2026-12-16) | [[architecture#5. NFR Mapping\|NFR Mapping]] และแถวการจำกัดอัตราต่อผู้ใช้, AI Gateway และ Secret Store (architecture ตารางคอมโพเนนต์, 4.13, หัวข้อ 6 ประเด็น 8, 11, หัวข้อ 7 ก่อน/หลัง), กติกากลาง api-spec, OP-21, OP-51 (ลำดับตรวจ), OP-57, OP-58, OP-50/OP-53 (ไม่มี operation ที่ Backend), ERR-RATE-LIMITED, ERR-PLAN-STALE, ERR-AI-UNAVAILABLE, api-spec 11.1/11.4, [[db-spec#3.24 AiUsageCounter (สถานะนับการเรียก AI)\|AiUsageCounter]] (ต่อผู้ใช้ วันที่นับตามวันปฏิทิน Asia/Bangkok จำนวนครั้งในวันนั้น Client เข้าถึงตรงไม่ได้), AiSuggestion, AiCallLog, [[detailed-design/ai-key-security]], [[detailed-design/ai-negativity-assist]], [[detailed-design/runway-coach]] | ช่องว่างรอบ 7 ปิดครบ: (ก) นับเฉพาะครั้งที่ได้แผนใช้ได้ ล้มเหลว/หมดเวลา/ตอบรูปแบบใช้ไม่ได้ไม่นับ (ข) เพดาน FR-17 แยกจาก FR-34 (ค) วัน = วันปฏิทิน Asia/Bangkok (ง) วิธีนับเมื่อพร้อมกัน: ระบุแล้วที่ detailed-design (ตรวจซ้ำและเพิ่ม +1 ในหน่วยเดียวตอนส่งมอบ ทิ้งผลถ้าถึงเพดานระหว่างรอ) และ architecture (จำกัดจำนวนอินสแตนซ์) **ที่ยังเปิด (spec ยังไม่กำหนด ไม่ใช่ช่องว่างของเอกสารเทคนิค):** เพดานตัวเลขของ FR-17 (OP-21/OP-57 ยังไม่ตอบ ERR-RATE-LIMITED ทุกชั้นตรงกัน) ข้อสังเกต: ประเด็นรายละเอียดวิธีนับเมื่อพร้อมกันที่ api-spec ส่งต่อไป technology-stack ยังเป็นแบบยกไป ซึ่งยอมรับได้เพราะ detailed-design มีพฤติกรรมครบแล้ว | `capture-requirement` เฉพาะเมื่อผู้ใช้ต้องการกำหนดเพดานตัวเลขของ FR-17 แล้วจึง `sync-api-db` และ `sync-detailed-design` (`ai-negativity-assist`) ไม่ต้องรันชั้นเทคนิคสำหรับสถานะปัจจุบัน |

สรุปจำนวน (รอบ 8): NFR ที่ตรวจ 9 ตัว **รองรับแล้ว 7 ตัว** (NFR-02, NFR-03, NFR-04, NFR-05, NFR-06, NFR-08, NFR-09) **รองรับบางส่วน 2 ตัว** (NFR-01 ต้นเหตุอยู่ที่ spec, NFR-07 ข้อแลกเปลี่ยนที่ตัดสินแล้ว) **ยังไม่รองรับ 0 ตัว**

เทียบรอบ 7 (รองรับ 6, บางส่วน 3): NFR-09 เลื่อนจากบางส่วนเป็นรองรับแล้ว เพราะคีย์ย้ายไปอยู่ใน Secret Store ฝั่ง Backend เรียก AI ผ่าน AI Gateway หลังยืนยันตัวตนและบทบาท จำกัด 10 ครั้งต่อนักศึกษาต่อวัน (Asia/Bangkok) ด้วย AiUsageCounter และข้อยกเว้นคีย์ฝั่งเบราว์เซอร์เลิกใช้แล้ว NFR-08 คงรองรับแล้วและปิดข้อสังเกตเรื่องลำดับ error แล้ว NFR-01 และ NFR-07 ไม่เปลี่ยน

## 2. ประเด็นที่ตรวจเป็นพิเศษ (รอบ 8)

### 2.1 NFR-09 และ NFR-08: เอกสารทุกชั้นตรงกับระบบที่ใช้งานจริงหรือยัง
- ตรวจหาข้อความสถานะเก่า ("ยังไม่เป็นไปตาม", "ยังไม่บังคับใช้", "รหัสอ้างอิงชุดข้อมูล", "คีย์อยู่ฝั่งเบราว์เซอร์") ในเอกสารเทคนิคทั้งหมด พบเฉพาะข้อความเชิงประวัติหรือข้อความปฏิเสธที่ถูกต้อง (architecture หัวข้อ 7 ระบุ "เดิม ... ตอนนี้ย้ายแล้ว", api-spec OP-50 และ runway-coach ระบุว่า "ไม่มีรหัสอ้างอิงชุดข้อมูล") ไม่มีข้อความที่อ้างว่ายังไม่บังคับใช้ค้างอยู่
- ลำดับตรวจ OP-51 ตรงกันทั้ง api-spec, architecture, detailed-design: สิทธิ์ > รูปแบบ > ERR-PLAN-STALE > ข้อมูลพอ > เพดาน > เรียก AI > นับ +1 เฉพาะแผนที่ใช้ได้
- OP-50/OP-53 คงเลขไว้แต่ระบุว่าไม่มี operation ฝั่ง Backend ตรงกันทุกชั้น จำนวนครั้งที่เหลือมากับผลของ OP-51
- OP-21/OP-57/OP-58 รองรับ FR-17 ผ่าน AI Gateway เฉพาะอาจารย์/Admin ที่ใช้งานอยู่ OP-58 ต้องถือล็อกที่ใช้ได้และเขียน AiSuggestion, AiCallLog, AuditEvent ในหน่วยเดียว ตรงกับ NFR-05
- AiUsageCounter ใน db-spec ตรงกับ api-spec และ detailed-design (ต่อผู้ใช้ วันที่นับ จำนวนครั้ง) และไม่เป็น attribute ของ SystemPolicy
- ข้อสังเกตด้านสถานะ: ผลนี้อาศัยสถานะที่เอกสารและ Backlog ระบุ ไม่ได้ตรวจซอร์สโค้ดโดยตรง

### 2.2 NFR-07: ผู้อ่าน audit รายวิชานักศึกษา (ยังเป็นข้อแลกเปลี่ยน)
- บันทึกครบ อ่านไม่ได้ผ่านระบบตามเจตนา OP-41 ไม่ส่งหมวดนี้ไม่ว่าตัวกรองใด ทุกชั้นตรงกัน ความเสี่ยงที่ยอมรับ: ข้อพิพาทเรื่องเกรดที่นักศึกษากรอกเองต้องอ่านจากที่เก็บข้อมูลตรง ถ้าต้องการผู้อ่านต้องเป็น requirement ใหม่

### 2.3 OP-52 กับ OP-06 ไม่ระบุการกันรอบซ้อนกัน (ยังเปิด ไม่เปลี่ยน)
- ทั้งสองแทนที่ข้อมูลการเรียนชุดเดียวกันและตั้ง SyncState ชุดเดียวกัน แต่ api-spec ไม่ระบุว่าใครกันใคร กระทบ NFR-03 โดยอ้อม ไม่ลดสถานะ ควรปิดที่ `sync-api-db` แล้ว `sync-detailed-design` ปรับ `learning-data-file-import` และ `data-sync`

### 2.4 ข้อสังเกตเดิมที่ไม่เปลี่ยน
- OP-55 แก้พร้อมกันคนหลังชนะโดยผู้แพ้ไม่รู้: ไม่กระทบสถานะ NFR-07 เพราะ audit บันทึกค่าก่อน-หลังตามจริง เป็นความเสี่ยงด้านความถูกต้องของข้อมูล ไม่ใช่ NFR ที่มีอยู่

## 3. คำแนะนำสรุป (แยกตามชั้น)

| ชั้นที่มีช่องว่าง | NFR | คำแนะนำ |
|--------------------|-----|---------|
| architecture.md | ไม่มีช่องว่าง | ไม่ต้องรัน |
| api-spec.md / db-spec.md | NFR-03 ประเด็นเสริม (OP-52 กับ OP-06 กันรอบซ้อน) | รัน `sync-api-db` (ไม่ต้องรอผู้ใช้ db-spec น่าจะไม่เปลี่ยนโครงสร้าง) ส่วนเพดานของ FR-17 รันหลังผู้ใช้กำหนดตัวเลขเท่านั้น |
| detailed-design/ | NFR-03 ประเด็นเสริม | หลัง `sync-api-db` รัน `sync-detailed-design` ปรับ `learning-data-file-import`, `data-sync` |
| spec ต้นทาง (ต้องให้ผู้ใช้ตัดสิน) | NFR-01, NFR-07, NFR-09 (ส่วน FR-17) | `capture-requirement`: นโยบาย PDPA/ระยะเวลาเก็บและการแยก ERR-FORBIDDEN/ERR-NOT-FOUND ของแถวผู้อื่น (NFR-01), ผู้อ่าน audit รายวิชากรอกเอง ถ้าต้องการ (NFR-07), เพดานตัวเลขของ FR-17 ถ้าต้องการ (NFR-09) |
| โค้ด | NFR-08, NFR-09 | ไม่มีงานค้าง (ทำเสร็จและ deploy แล้ว 2026-12-16 ตาม Backlog) |
| technology-stack.md | NFR-09 | รายละเอียดผลิตภัณฑ์ที่เก็บความลับและวิธีนับให้แม่นเมื่อพร้อมกัน ผ่าน `/sync-technical-spec` เมื่อผู้ใช้พร้อม (ไม่เร่งด่วน) |

## 4. เอกสารที่เกี่ยวข้อง
- [[architecture]]
- [[api-spec]]
- [[db-spec]]
- [[technology-stack]]
- [[../../01-requirements/backlog|Backlog]]
