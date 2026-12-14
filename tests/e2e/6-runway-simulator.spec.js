const path = require("path");
const { test, expect } = require("@playwright/test");
const { login } = require("./helpers");

// Emulator only. Needs: emulators running, seeded accounts and TEST_PASSWORD set. The tests create their
// own grade rule in riskThresholdRules (the seed has none) and put back whatever grade rules existed when
// they finish. firebase-admin is taken from functions/node_modules and talks to the Firestore emulator only.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const admin = require(path.resolve(__dirname, "../../functions/node_modules/firebase-admin"));
if (!admin.apps.length) admin.initializeApp({ projectId: "demo-grade-runway" });
const db = admin.firestore();

const STUDENT1 = "stu-1";
const STUDENT2 = "stu-2";
const BASE_RULE = 2.5;

async function clearCourses(uid) {
  const snap = await db.collection("selfReportedCourses").where("learnerId", "==", uid).get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

let savedRules = [];
async function snapshotGradeRules() {
  const snap = await db.collection("riskThresholdRules").where("variable", "==", "grade").get();
  savedRules = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
}
async function setGradeRule(value) {
  const snap = await db.collection("riskThresholdRules").where("variable", "==", "grade").get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
  if (value !== null) {
    await db.collection("riskThresholdRules").doc("rule-grade").set({ variable: "grade", name: "e2e grade", threshold: value, updatedBy: "rev-2" });
  }
}
async function restoreGradeRules() {
  const snap = await db.collection("riskThresholdRules").where("variable", "==", "grade").get();
  await Promise.all(snap.docs.map((d) => d.ref.delete()));
  await Promise.all(savedRules.map((r) => db.collection("riskThresholdRules").doc(r.id).set(r.data)));
}

const rows = (page) => page.locator('[data-testid="sim-course-row"]');

async function openSim(page, who = "student1") {
  await login(page, who, "/dashboard/");
  await expect(page.locator("#simCard")).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", /.+/);
}

// grade: "" (none) or a points value as string
async function addCourse(page, name, credits, grade, expectedRows) {
  await page.fill("#simName", name);
  await page.fill("#simCredits", String(credits));
  await page.selectOption("#simGrade", grade);
  await page.click("#simSave");
  await expect(rows(page)).toHaveCount(expectedRows);
  await expect(page.locator("#simSave")).toBeEnabled();
}

test.describe("6. Runway Simulator card on /dashboard/ (emulator)", () => {
  test.beforeAll(async () => {
    await snapshotGradeRules();
    await setGradeRule(BASE_RULE);
  });
  test.afterAll(async () => {
    await restoreGradeRules();
    await clearCourses(STUDENT1);
    await clearCourses(STUDENT2);
  });
  test.beforeEach(async () => {
    await clearCourses(STUDENT1);
    await clearCourses(STUDENT2);
    await setGradeRule(BASE_RULE);
  });

  test("1. card is for students only", async ({ page, browser }) => {
    await openSim(page, "student1");
    await expect(page.locator("#simForm")).toBeVisible();

    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    await login(p2, "advisor1", "/dashboard/");
    await expect(p2.locator("#who")).toBeVisible({ timeout: 20000 });
    await expect(p2.locator("#simCard")).toBeHidden();
    await ctx2.close();

    const ctx3 = await browser.newContext();
    const p3 = await ctx3.newPage();
    await login(p3, "reviewer2", "/admin/"); // admin goes to its own page
    await p3.goto("/dashboard/#emulator");
    await p3.waitForURL(/\/admin\//, { timeout: 10000 });
    await expect(p3.locator("#simCard")).toHaveCount(0);
    await ctx3.close();

    const ctx4 = await browser.newContext();
    const p4 = await ctx4.newPage();
    await login(p4, "norole");
    await expect(p4).toHaveURL(/\/login\//);
    await expect(p4.locator("#simCard")).toHaveCount(0);
    await ctx4.close();
  });

  test("2. add, edit, delete a course", async ({ page }) => {
    await openSim(page);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-courses");
    await expect(page.locator("#simPrivacy")).toBeVisible();

    await addCourse(page, "MATH101", 3, "2", 1);
    const row = rows(page).first();
    await expect(row).toContainText("MATH101");
    await expect(row).toContainText("3 หน่วยกิต");
    await expect(row).toContainText("กรอกโดยนักศึกษา ยังไม่ได้ยืนยันกับมหาวิทยาลัย");

    await row.locator(".sim-edit").click();
    await expect(page.locator("#simName")).toHaveValue("MATH101");
    await expect(page.locator("#simCancel")).toBeVisible();
    await page.fill("#simName", "MATH102");
    await page.fill("#simCredits", "4");
    await page.click("#simSave");
    await expect(rows(page).first()).toContainText("MATH102");
    await expect(rows(page).first()).toContainText("4 หน่วยกิต");
    await expect(rows(page)).toHaveCount(1);
    await expect(page.locator("#simCancel")).toBeHidden();

    page.once("dialog", (d) => d.accept());
    await rows(page).first().locator(".sim-delete").click();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-courses");
  });

  test("3. threshold, what-if grades, expected grades are never saved", async ({ page }) => {
    await openSim(page);
    await expect(page.locator("#simThreshold")).toHaveText("2.50");
    await addCourse(page, "C-course", 3, "2", 1);
    await addCourse(page, "Open1", 3, "", 2);
    await addCourse(page, "Open2", 3, "", 3);

    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "can-escape");
    await expect(page.locator("#simVerdict")).toContainText("2.75");
    await expect(page.locator("#simVerdict")).toContainText("B");

    const sels = page.locator("select.sim-expected");
    await expect(sels).toHaveCount(2);
    await sels.nth(0).selectOption("4");
    await expect(page.locator("#simVerdict")).toContainText("1.50");
    await expect(page.locator("#simVerdict")).toContainText("D+");

    await sels.nth(1).selectOption("3");
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "safe");
    await expect(page.locator("#simRemaining")).toHaveText("0");
    await expect(page.locator("#simMean")).toHaveText("3.00");

    // Firestore: no 'expected' field was written
    const docs = (await db.collection("selfReportedCourses").where("learnerId", "==", STUDENT1).get()).docs;
    expect(docs.length).toBe(3);
    for (const d of docs) expect(Object.keys(d.data())).not.toContain("expected");
    const before = JSON.stringify(docs.map((d) => [d.id, d.data()]).sort());

    await page.reload();
    await expect(rows(page)).toHaveCount(3);
    const sels2 = page.locator("select.sim-expected");
    await expect(sels2).toHaveCount(2);
    await expect(sels2.nth(0)).toHaveValue("");
    await expect(sels2.nth(1)).toHaveValue("");
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "can-escape");

    const after = (await db.collection("selfReportedCourses").where("learnerId", "==", STUDENT1).get()).docs;
    expect(JSON.stringify(after.map((d) => [d.id, d.data()]).sort())).toBe(before);
  });

  test("4a. cannot-escape: F plus one open course, threshold 2.5", async ({ page }) => {
    await openSim(page);
    await addCourse(page, "Failed", 3, "0", 1);
    await addCourse(page, "Open", 3, "", 2);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "cannot-escape");
    await expect(page.locator("#simVerdict")).toContainText("5.00");
  });

  test("4b. safe-regardless: A, A and an open course, threshold 2.0", async ({ page }) => {
    await setGradeRule(2.0);
    await openSim(page);
    await expect(page.locator("#simThreshold")).toHaveText("2.00");
    await addCourse(page, "Top1", 3, "4", 1);
    await addCourse(page, "Top2", 3, "4", 2);
    await addCourse(page, "Open", 3, "", 3);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "safe-regardless");
  });

  test("5. no threshold set: no verdict against a threshold, nothing to type", async ({ page }) => {
    await setGradeRule(null);
    try {
      await openSim(page);
      await expect(page.locator("#simThreshold")).toHaveText("ยังไม่ได้ตั้งเกณฑ์");
      await addCourse(page, "Any", 3, "3", 1);
      await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-threshold");
      await expect(page.locator("#simThreshold")).toHaveText("ยังไม่ได้ตั้งเกณฑ์");
      // the only inputs in the card are the course form fields (name, credits) and selects
      await expect(page.locator("#simCard input")).toHaveCount(2);
      await expect(page.locator("#simCard input[id*=hreshold], #simCard [name*=hreshold]")).toHaveCount(0);
    } finally {
      await setGradeRule(BASE_RULE);
    }
  });

  test("6. form validation blocks bad input and saves nothing", async ({ page }) => {
    await openSim(page);
    const err = page.locator("#simFormError");

    await page.fill("#simName", "");
    await page.fill("#simCredits", "3");
    await page.click("#simSave");
    await expect(err).toBeVisible();
    await expect(err).toContainText("ต้องระบุชื่อวิชา");

    await page.fill("#simName", "Bad");
    await page.fill("#simCredits", "0");
    await page.click("#simSave");
    await expect(err).toContainText("หน่วยกิตต้องเป็นตัวเลขมากกว่า 0");

    await page.fill("#simCredits", "13");
    await page.click("#simSave");
    await expect(err).toContainText("ไม่เกิน 12");

    await expect(rows(page)).toHaveCount(0);
    const snap = await db.collection("selfReportedCourses").where("learnerId", "==", STUDENT1).get();
    expect(snap.size).toBe(0);
  });

  test("7. student2 does not see student1's courses", async ({ page, browser }) => {
    await openSim(page, "student1");
    await addCourse(page, "Private-S1", 3, "3", 1);

    const ctx = await browser.newContext();
    const p2 = await ctx.newPage();
    await openSim(p2, "student2");
    await expect(rows(p2)).toHaveCount(0);
    await expect(p2.locator("#simCourseList")).not.toContainText("Private-S1");
    await expect(p2.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-courses");
    await ctx.close();
  });

  test("8. unreachable backend shows the unavailable notice, page keeps working", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route("**/listMyCourses", (r) => r.abort());
    await page.route("**/getLearnerSituation", (r) => r.abort());
    await login(page, "student1", "/dashboard/");
    await expect(page.locator("#simUnavailable")).toBeVisible({ timeout: 20000 });
    await expect(page.locator("#simUnavailable")).toContainText("เชื่อมต่อระบบไม่ได้");
    await expect(page.locator("#simBody")).toBeHidden();
    await expect(page.locator("#who")).toBeVisible();
    await expect(page.locator("#chatApp")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("9. Firestore document: source, learnerId, audit event", async ({ page }) => {
    const auditCount = async () =>
      (await db.collection("auditEvents").where("type", "==", "course_save").get()).size;
    const before = await auditCount();
    await openSim(page);
    await addCourse(page, "Audit1", 2, "3", 1);

    const snap = await db.collection("selfReportedCourses").where("learnerId", "==", STUDENT1).get();
    expect(snap.size).toBe(1);
    const d = snap.docs[0].data();
    expect(d.source).toBe("self-reported");
    expect(d.learnerId).toBe(STUDENT1);
    expect(d.name).toBe("Audit1");
    expect(d.credits).toBe(2);
    expect(d.grade).toBe(3);
    expect(await auditCount()).toBe(before + 1);
  });
});
