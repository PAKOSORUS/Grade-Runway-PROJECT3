// Display-time translation of text that the Backend (functions/) and shared/ai.js
// produce in Thai: error messages, risk explanations, advice, alert reasons and
// AI errors. The Backend is not changed and old stored records keep their Thai
// text, so the page translates when it shows the text.
//
// Each row is [Thai template, English template]. {name} marks a variable part.
// A Thai template is matched against the whole text; the first ": " split is also
// tried so "<rule name>: <explanation>" and "grades[3]: <problem>" work. Text that
// matches nothing (chat content, rejection reasons, user names, AI summaries)
// is shown unchanged. In Thai mode nothing is changed at all.
//
// Pure module apart from the import below; functions/test/backend-text.test.js
// checks that every Thai message in functions/lib has a row here.

import { getLang, setParamFilter } from "./i18n.js";

export const BACKEND_TEXT = [
  // errors.js
  ["ต้องเข้าสู่ระบบก่อน", "You must sign in first"],
  ["ไม่มีสิทธิ์ทำรายการนี้", "You do not have permission to do this"],
  // channels.js
  ["ต้องระบุ courseId", "courseId is required"],
  ["ไม่พบห้องแชทของรายวิชานี้", "Chat room for this course not found"],
  ["ห้องแชทของรายวิชานี้ปิดอยู่", "The chat room for this course is closed"],
  ["ข้อความมีคำที่ไม่เหมาะสม กรุณาแก้ไขก่อนส่ง", "Your message contains inappropriate words. Please edit it before sending"],
  ["ส่งข้อความเร็วเกินไป กรุณารอสักครู่", "You are sending messages too fast. Please wait a moment"],
  ["รายงานข้อความของตัวเองไม่ได้", "You cannot report your own message"],
  ["ข้อความนี้ไม่แสดงในห้องแล้ว", "This message is no longer shown in the room"],
  ["action ต้องเป็น hide หรือ restore", "action must be hide or restore"],
  // accounts.js
  ["ต้องระบุบทบาทอย่างน้อยหนึ่งบทบาท", "At least one role is required"],
  ["บทบาทไม่ถูกต้อง", "Invalid role"],
  ["ต้องระบุ uid", "uid is required"],
  ["ชื่อไม่ถูกต้อง", "Invalid name"],
  ["อีเมลไม่ถูกต้อง", "Invalid email"],
  ["สถานะไม่ถูกต้อง", "Invalid status"],
  ["บัญชีใหม่ต้องมีชื่อและบทบาท", "A new account needs a name and roles"],
  ["ไม่สามารถถอนสิทธิ์ Admin หรือปิดบัญชีของตัวเองได้", "You cannot remove your own Admin role or disable your own account"],
  ["ไม่พบบัญชีครู/อาจารย์ที่ปรึกษา หรือผู้เรียน", "Advisor or learner account not found"],
  ["บัญชีครู/อาจารย์ที่ปรึกษาต้องใช้งานอยู่และมีบทบาท advisor", "The advisor account must be active and have the advisor role"],
  ["บัญชีผู้เรียนต้องใช้งานอยู่และมีบทบาท student", "The learner account must be active and have the student role"],
  ["ต้องระบุ advisorId และ learnerId", "advisorId and learnerId are required"],
  ["ผู้เรียนอยู่ในความดูแลของครูคนนี้แล้ว", "This learner is already assigned to this advisor"],
  ["ไม่พบความสัมพันธ์ที่ใช้งานอยู่", "No active assignment found"],
  ["ต้องระบุ learnerId, fromAdvisorId และ toAdvisorId ที่ต่างกัน", "learnerId, fromAdvisorId and toAdvisorId are required and the two advisors must differ"],
  ["ไม่พบความสัมพันธ์เดิมที่ใช้งานอยู่", "No active original assignment found"],
  ["ผู้เรียนอยู่ในความดูแลของครูปลายทางแล้ว", "The learner is already assigned to the target advisor"],
  // chat.js
  ["ตรวจข้อความที่ตัวเองส่งไม่ได้", "You cannot review a message you sent"],
  ["ต้องระบุข้อความ", "A message is required"],
  ["ข้อความยาวเกิน {n} ตัวอักษร", "The message is longer than {n} characters"],
  ["ไม่ผ่านเกณฑ์ผู้ส่งข้อความ", "You do not meet the requirements to send messages"],
  ["ต้องระบุ originalId", "originalId is required"],
  ["ไม่พบข้อความเดิม", "Original message not found"],
  ["ส่งใหม่ได้เฉพาะข้อความที่ถูกปฏิเสธ", "Only rejected messages can be resubmitted"],
  ["ข้อความนี้มีข้อความใหม่ที่รออนุมัติหรืออนุมัติแล้ว", "This message already has a newer message that is pending or approved"],
  ["limit ต้องเป็นจำนวนเต็ม 1-{n}", "limit must be an integer from 1 to {n}"],
  ["ต้องระบุ messageId", "messageId is required"],
  ["ไม่พบข้อความ", "Message not found"],
  ["ข้อความนี้ไม่ได้อยู่ในสถานะรออนุมัติ", "This message is not pending approval"],
  ["ข้อความนี้ถูกผู้ตรวจคนอื่นล็อกอยู่", "This message is locked by another reviewer"],
  ["outcome ต้องเป็น approve หรือ reject", "outcome must be approve or reject"],
  ["ต้องระบุว่าเป็นเชิงลบหรือไม่เชิงลบ", "You must state whether the message is negative or not negative"],
  ["การปฏิเสธต้องระบุเหตุผล", "A rejection needs a reason"],
  ["ต้องแนบ token ของล็อก", "The lock token is required"],
  [
    "คำตัดสินถูกปฏิเสธ: ไม่ได้ถือล็อกที่ใช้ได้ (หมดเวลา ถูกปลด หรือผู้อื่นล็อกต่อ)",
    "Decision rejected: you do not hold a valid lock (it expired, was released, or another reviewer locked it)",
  ],
  ["ข้อความนี้ไม่ได้ถูกล็อก", "This message is not locked"],
  ["summary ไม่อยู่ในรูปแบบที่กำหนด", "summary is not in the required format"],
  ["input ต้องมีเฉพาะ content และ previous (content, reason)", "input must contain only content and previous (content, reason)"],
  ["output ต้องเป็นข้อความไม่เกิน {n} ตัวอักษร", "output must be text of at most {n} characters"],
  ["ต้องระบุ model", "model is required"],
  [
    "บันทึกสรุป AI ไม่ได้: ไม่ได้ถือล็อกที่ใช้ได้ (หมดเวลา ถูกปลด หรือผู้อื่นล็อกต่อ)",
    "Cannot save the AI summary: you do not hold a valid lock (it expired, was released, or another reviewer locked it)",
  ],
  // catalog.js / courses.js
  ["รหัสวิชาต้องยาว 1-{n} ตัวอักษร และใช้ได้เฉพาะ A-Z 0-9 และ -", "The course code must be 1-{n} characters, using only A-Z, 0-9 and -"],
  ["รหัสอ้างอิงรายวิชาไม่ถูกต้อง", "Invalid course reference"],
  ["รหัสวิชานี้มีอยู่ในรายการแล้ว", "This course code already exists in the catalog"],
  ["รายการวิชากลางมีได้ไม่เกิน {n} วิชา", "The catalog can hold at most {n} courses"],
  ["แก้ไขรหัสวิชาไม่ได้", "The course code cannot be changed"],
  ["ไม่พบรายวิชาในรายการกลาง", "Course not found in the catalog"],
  ["ต้องระบุรายวิชา", "A course is required"],
  ["สถานะต้องเป็น active หรือ inactive", "Status must be active or inactive"],
  ["รหัสแถวรายวิชาไม่ถูกต้อง", "Invalid course row id"],
  ["ต้องเลือกรายวิชา", "Please select a course"],
  ["เลือกรายวิชานี้ไปแล้ว", "You have already selected this course"],
  ["รายวิชานี้ถูกปิดใช้งาน", "This course has been deactivated"],
  ["ต้องระบุชื่อวิชา", "A course name is required"],
  ["ชื่อวิชายาวเกิน {n} ตัวอักษร", "The course name is longer than {n} characters"],
  ["หน่วยกิตต้องเป็นตัวเลขมากกว่า 0 และไม่เกิน {n}", "Credits must be a number greater than 0 and at most {n}"],
  ["เกรดต้องเป็นหนึ่งใน {list} หรือยังไม่มีเกรด", "Grade must be one of {list} or no grade yet"],
  ["รหัสวิชาไม่ถูกต้อง", "Invalid course id"],
  ["บันทึกรายวิชาได้ไม่เกิน {n} วิชา", "You can save at most {n} courses"],
  ["ไม่พบรายวิชา", "Course not found"],
  ["ต้องระบุรหัสวิชา", "A course id is required"],
  // history.js
  ["category ไม่ถูกต้อง", "Invalid category"],
  ["targetId ไม่ถูกต้อง", "Invalid targetId"],
  // learners.js, situation.js
  ["ต้องระบุ learnerId", "learnerId is required"],
  ["ไม่พบผู้เรียน", "Learner not found"],
  // policy.js
  ["ความถี่รอบซิงก์ต้องเป็นตัวเลขมากกว่า 0", "The sync interval must be a number greater than 0"],
  ["ระยะเวลาล็อกต้องเป็นตัวเลขมากกว่า 0", "The lock duration must be a number greater than 0"],
  ["นโยบายแสดงชื่อต้องเป็นแสดงชื่อหรือซ่อนชื่อ", "The name policy must be show names or hide names"],
  ["เกณฑ์สัดส่วนต้องอยู่ระหว่าง 0-100", "The ratio threshold must be between 0 and 100"],
  ["ต้องระบุค่าที่จะแก้อย่างน้อยหนึ่งค่า", "At least one value to change is required"],
  // register.js
  ["ต้องระบุชื่อ", "A name is required"],
  ["ชื่อยาวเกิน {n} ตัวอักษร", "The name is longer than {n} characters"],
  ["บัญชีต้องมีอีเมล", "The account must have an email"],
  ["ยังไม่มีบัญชีผู้ใช้ในระบบ", "No user account exists in the system yet"],
  ["บัญชีถูกปิดใช้งาน", "This account has been disabled"],
  // risk.js: explanations (stored in riskAssessments and notifications), advice, errors
  ["ผลการเรียนล่าสุด ({period}) เฉลี่ย {observed} ต่ำกว่าเกณฑ์ {limit}", "Latest grades ({period}) average {observed}, below the threshold {limit}"],
  ["อัตราการเข้าเรียนล่าสุด ({period}) {observed}% ต่ำกว่าเกณฑ์ {limit}%", "Latest attendance rate ({period}) is {observed}%, below the threshold {limit}%"],
  ["ส่งงานแล้ว {observed}% ของงานที่ต้องส่ง ({period}) ต่ำกว่าเกณฑ์ {limit}%", "Submitted {observed}% of the required work ({period}), below the threshold {limit}%"],
  [
    "ผลการเรียนลดลงต่อเนื่อง {observed} ช่วงเวลา (เกณฑ์ตั้งแต่ {limit} ช่วงเวลาขึ้นไป)",
    "Grades have declined for {observed} consecutive periods (threshold: {limit} periods or more)",
  ],
  [
    "ทบทวนเนื้อหาของวิชาที่คะแนนต่ำ และปรึกษาผู้สอนหรือครูที่ปรึกษาเรื่องแนวทางปรับปรุงผลการเรียน",
    "Review the content of the courses with low scores, and talk to your instructor or advisor about how to improve your results.",
  ],
  [
    "เพิ่มการเข้าเรียนให้สม่ำเสมอ และแจ้งครูที่ปรึกษาหากมีอุปสรรคที่ทำให้เข้าเรียนไม่ได้",
    "Attend classes more regularly, and tell your advisor if something prevents you from attending.",
  ],
  [
    "จัดตารางส่งงานที่ค้างอยู่ เริ่มจากงานที่ใกล้กำหนดก่อน และขอคำแนะนำหากติดขัด",
    "Plan a schedule for the outstanding work, starting with what is due soonest, and ask for help if you get stuck.",
  ],
  [
    "ผลการเรียนลดลงต่อเนื่อง ควรหาสาเหตุร่วมกับครูที่ปรึกษาก่อนผลจะแย่ลงอีก",
    "Your grades keep declining. Work out the cause with your advisor before results get worse.",
  ],
  [
    "ข้อมูลย้อนหลังยังน้อย ระบบประเมินด้วยกฎพื้นฐานเท่านั้น ขณะนี้ยังไม่พบความเสี่ยง ให้ติดตามผลการเรียนต่อไป",
    "There is little history yet, so only the basic rules were used. No risk found for now; keep following your results.",
  ],
  [
    "ขณะนี้ผลการเรียน การเข้าเรียน และการส่งงานอยู่ในเกณฑ์ ให้รักษาความสม่ำเสมอต่อไป",
    "Your grades, attendance and submissions are all within the thresholds. Keep up the consistency.",
  ],
  ["ยังไม่เคยซิงก์สำเร็จ จึงไม่ประเมินความเสี่ยง", "No sync has succeeded yet, so risk is not assessed"],
  // sync.js: record problems, failure alerts
  ["ต้องเป็นออบเจ็กต์", "Must be an object"],
  ["ต้องมี {field}", "{field} is required"],
  ["ต้องมี learnerId หรือ email", "learnerId or email is required"],
  ["ระบุ learnerId หรือ email อย่างใดอย่างหนึ่งเท่านั้น", "Give either learnerId or email, not both"],
  ["email ไม่ถูกต้อง", "email is invalid"],
  [
    "ไม่พบผู้เรียนในระบบที่ตรงกับข้อมูลสักคน ตรวจ learnerId หรือ email อีกครั้ง",
    "No learner in the system matches the data. Check the learnerId or email values",
  ],
  ["grade ต้องเป็นตัวเลขไม่ติดลบ", "grade must be a non-negative number"],
  ["rate ต้องเป็นตัวเลข 0-100", "rate must be a number from 0 to 100"],
  ["required และ submitted ต้องเป็นจำนวนเต็มไม่ติดลบ", "required and submitted must be non-negative integers"],
  ["submitted ต้องไม่เกิน required", "submitted must not exceed required"],
  [
    "รูปแบบข้อมูลไม่ถูกต้อง ต้องเป็นออบเจ็กต์ที่มี grades, attendance, assignments",
    "Invalid data format: it must be an object with grades, attendance and assignments",
  ],
  ["ไม่มีรายการ {field}", "Missing list {field}"],
  ["ไม่มีข้อมูลสักรายการ", "There are no records at all"],
  ["จำนวนรายการเกิน {n}", "Too many records (over {n})"],
  ["ซ้ำกับรายการก่อนหน้า (learnerId, course, period เดียวกัน)", "Duplicate of an earlier record (same learnerId, course and period)"],
  ["บันทึกข้อมูลไม่สำเร็จ: {message}", "Saving the data failed: {message}"],
  [
    "ซิงก์ล้มเหลว ระบบใช้ข้อมูลที่ซิงก์สำเร็จครั้งล่าสุดต่อไป: {first} (และอีก {n} รายการ)",
    "Sync failed. The system keeps using the last successfully synced data: {first} (and {n} more)",
  ],
  [
    "ซิงก์ล้มเหลว ระบบใช้ข้อมูลที่ซิงก์สำเร็จครั้งล่าสุดต่อไป: {first}",
    "Sync failed. The system keeps using the last successfully synced data: {first}",
  ],
  [
    "ซิงก์ครั้งแรกล้มเหลว ระบบยังไม่ประเมินความเสี่ยงจนกว่าจะซิงก์สำเร็จ: {first} (และอีก {n} รายการ)",
    "The first sync failed. Risk is not assessed until a sync succeeds: {first} (and {n} more)",
  ],
  [
    "ซิงก์ครั้งแรกล้มเหลว ระบบยังไม่ประเมินความเสี่ยงจนกว่าจะซิงก์สำเร็จ: {first}",
    "The first sync failed. Risk is not assessed until a sync succeeds: {first}",
  ],
  // thresholds.js
  ["ค่า threshold ต้องเป็นตัวเลข", "The threshold must be a number"],
  ["ค่า threshold ของการเข้าเรียนและการส่งงานต้องอยู่ระหว่าง 0-100", "The attendance and submission thresholds must be between 0 and 100"],
  ["ค่า threshold ของเกรดต้องอยู่ระหว่าง 0-4.0 และเพิ่มทีละ 0.5", "The grade threshold must be between 0 and 4.0, in steps of 0.5"],
  [
    "ค่า threshold ของแนวโน้มต้องเป็นจำนวนช่วงเวลาที่ลดลงต่อเนื่อง (จำนวนเต็ม 1 ขึ้นไป)",
    "The trend threshold must be a number of consecutive declining periods (an integer of 1 or more)",
  ],
  ["ตัวแปรที่ประเมินต้องเป็นหนึ่งใน {list}", "The variable must be one of {list}"],
  ["ต้องระบุชื่อกฎ", "A rule name is required"],
  ["รหัสกฎไม่ถูกต้อง", "Invalid rule id"],
  ["ไม่พบกฎ threshold", "Threshold rule not found"],
  // lib/ai-gateway.js
  ["บริการ AI ยังไม่ได้ตั้งค่า", "The AI service is not set up yet"],
  ["เรียก AI ไม่สำเร็จ ลองใหม่อีกครั้ง", "The AI call failed. Please try again."],
  ["กรุณาวางเนื้อหาที่ต้องการทบทวน", "Please paste the material you want to review"],
  ["เนื้อหายาวเกิน {n} ตัวอักษร", "The text is longer than {n} characters"],
  ["เนื้อหาสั้นเกินไป ต้องมีอย่างน้อย {n} ตัวอักษร", "The text is too short: at least {n} characters are needed"],
  ["วิชาที่เลือกไม่ถูกต้อง", "The selected course is not valid"],
  ["สร้างควิซครบ 5 ครั้งของวันนี้แล้ว ลองใหม่พรุ่งนี้", "You have created all 5 quizzes for today. Try again tomorrow."],
  ["เรียก AI ครบ 15 ครั้งของวันนี้แล้ว ลองใหม่พรุ่งนี้", "You have used all 15 AI calls for today. Try again tomorrow."],
  ["ขอแผนครบ 10 ครั้งของวันนี้แล้ว ลองใหม่พรุ่งนี้", "You have used all 10 plan requests for today. Please try again tomorrow."],
  ["ข้อมูลรายวิชาเปลี่ยนไปแล้ว โปรดตรวจดูแล้วขอแผนใหม่", "Your courses changed. Please check them and ask for a new plan."],
  ["เกรดที่ตั้งเป้าไม่ถูกต้อง", "Invalid target grades"],
  ["ไม่มีเนื้อหาข้อความให้วิเคราะห์", "There is no message content to analyze"],
  ["ไม่มีเนื้อหาข้อความให้สรุป", "There is no message content to summarize"],
  ["ยังไม่มีข้อมูลพอให้โค้ชวางแผน", "There is not enough data for the coach to plan yet"],
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A Thai template becomes an anchored regex; {name} becomes a named capture.
function compile([th, en]) {
  const names = [];
  let literal = 0;
  const source = th
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m) {
        literal += part.length;
        return escapeRe(part);
      }
      names.push(m[1]);
      return `(?<${m[1]}>.+?)`;
    })
    .join("");
  return { re: new RegExp(`^${source}$`, "s"), en, literal };
}

// Longest literal first, so the most specific template wins.
const COMPILED = BACKEND_TEXT.map(compile).sort((a, b) => b.literal - a.literal);

const fill = (template, params) =>
  template.replace(/\{(\w+)\}/g, (m, name) => (name in params ? translateBackend(params[name]) : m));

function matchOne(text) {
  for (const c of COMPILED) {
    const m = c.re.exec(text);
    if (m) return fill(c.en, m.groups ?? {});
  }
  return null;
}

function translateLine(line) {
  const whole = matchOne(line);
  if (whole !== null) return whole;
  // "<prefix>: <message>" such as "Grade rule: ..." or "grades[3]: ..."
  let at = line.indexOf(": ");
  while (at > 0) {
    const rest = matchOne(line.slice(at + 2));
    if (rest !== null) return `${line.slice(0, at)}: ${rest}`;
    at = line.indexOf(": ", at + 2);
  }
  return line;
}

// Returns the text in the current language. Thai mode and unknown text pass through.
export function translateBackend(text) {
  if (typeof text !== "string" || text === "" || getLang() === "th") return text;
  // Several messages may be joined (lines, or " | " in sync error lists).
  return text
    .split("\n")
    .map((line) => line.split(" | ").map(translateLine).join(" | "))
    .join("\n");
}

// Every t() parameter may be backend text (e.g. an error inside a status line).
setParamFilter(translateBackend);
