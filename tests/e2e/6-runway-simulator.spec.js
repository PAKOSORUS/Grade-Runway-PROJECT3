const path = require("path");
const { test, expect: baseExpect } = require("@playwright/test");
const { login } = require("./helpers");

// The Functions emulator starts each callable on its first call, which can take several seconds, so a
// wait for the result of a Backend call gets a longer limit than the 5 s default (still condition based).
const expect = baseExpect.configure({ timeout: 20000 });

// Emulator only. Needs: emulators running, seeded accounts and TEST_PASSWORD set. The tests create their
// own grade rule in riskThresholdRules (the seed has none) and put back whatever grade rules existed when
// they finish. They also create their own catalog courses (ids start with E2E-) in courseCatalog and delete
// them afterwards; the seeded catalog courses are not touched. The page language is forced to Thai because
// the assertions below read Thai text (the app default is English). firebase-admin is taken from functions/node_modules and talks to the Firestore emulator only.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const admin = require(path.resolve(__dirname, "../../functions/node_modules/firebase-admin"));
if (!admin.apps.length) admin.initializeApp({ projectId: "demo-grade-runway" });
const db = admin.firestore();

const STUDENT1 = "stu-1";
const STUDENT2 = "stu-2";
const BASE_RULE = 2.5;

// Catalog courses owned by this spec. E2E-OLD is inactive.
const CATALOG = {
  "E2E-MATH": { name: "E2E Calculus", credits: 3, status: "active" },
  "E2E-STAT": { name: "E2E Statistics", credits: 4, status: "active" },
  "E2E-ART": { name: "E2E Art", credits: 2, status: "active" },
  "E2E-OLD": { name: "E2E Retired", credits: 2, status: "inactive" },
};
async function resetCatalog() {
  for (const [code, c] of Object.entries(CATALOG)) {
    await db.collection("courseCatalog").doc(code).set({ code, ...c, createdAt: new Date(), updatedAt: new Date() });
  }
}
async function removeCatalog() {
  await Promise.all(Object.keys(CATALOG).map((code) => db.collection("courseCatalog").doc(code).delete()));
}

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

// A page whose language is Thai (set before any script runs).
async function thaiPage(browser) {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem("gr.lang", "th"));
  return { ctx, page: await ctx.newPage() };
}

const rows = (page) => page.locator('[data-testid="sim-course-row"]');

// The dashboard shows one pill tab at a time; the Simulator card is not the first one.
async function selectSimTab(page) {
  const card = page.locator("#simCard");
  await expect(card).toHaveAttribute("aria-labelledby", /pill-tab-\d+/, { timeout: 20000 });
  const tabId = await card.getAttribute("aria-labelledby");
  await page.click("#" + tabId);
}

async function openSim(page, who = "student1") {
  await login(page, who, "/dashboard/");
  await selectSimTab(page);
  await expect(page.locator("#simCard")).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", /.+/);
}

const courseOptions = (page) => page.locator("#simCourse option:not([value=''])");

// Pick a catalog course (by code) with the search box and dropdown. grade: "" (none) or a points value as string.
async function addCourse(page, code, grade, expectedRows) {
  await page.fill("#simCourseSearch", code);
  await page.selectOption("#simCourse", code);
  await page.selectOption("#simGrade", grade);
  await page.click("#simSave");
  await expect(rows(page)).toHaveCount(expectedRows);
  await expect(page.locator("#simSave")).toBeEnabled();
  await expect(page.locator("#simCourse")).toHaveValue("");
}

test.describe("6. Runway Simulator card on /dashboard/ (emulator)", () => {
  test.describe.configure({ timeout: 90000 });
  test.beforeAll(async () => {
    await snapshotGradeRules();
    await setGradeRule(BASE_RULE);
    await resetCatalog();
  });
  test.afterAll(async () => {
    await restoreGradeRules();
    await removeCatalog();
    await clearCourses(STUDENT1);
    await clearCourses(STUDENT2);
  });
  test.beforeEach(async ({ page }) => {
    await page.context().addInitScript(() => localStorage.setItem("gr.lang", "th"));
    await clearCourses(STUDENT1);
    await clearCourses(STUDENT2);
    await setGradeRule(BASE_RULE);
    await resetCatalog();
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

  test("2. pick from the dropdown, credits show automatically, picked course leaves the list, edit grade, delete", async ({ page }) => {
    await openSim(page);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-courses");
    await expect(page.locator("#simPrivacy")).toBeVisible();
    // there is no free-text name or credits input any more
    await expect(page.locator("#simName")).toHaveCount(0);
    await expect(page.locator("#simCredits")).toHaveCount(0);

    // search filters by code or name; inactive courses are never offered
    await page.fill("#simCourseSearch", "e2e");
    await expect(courseOptions(page)).toHaveCount(3);
    await expect(page.locator("#simCourse")).not.toContainText("E2E-OLD");
    await page.fill("#simCourseSearch", "e2e statistics");
    await expect(courseOptions(page)).toHaveCount(1);
    await expect(courseOptions(page).first()).toHaveText("E2E-STAT — E2E Statistics");
    await expect(page.locator("#simNoMatch")).toBeHidden();
    await page.fill("#simCourseSearch", "zzz-no-match");
    await expect(courseOptions(page)).toHaveCount(0);
    await expect(page.locator("#simNoMatch")).toBeVisible();
    await expect(page.locator("#simNoMatch")).toHaveText("ไม่พบวิชาที่ตรงกับคำค้น");

    // credits come from the catalog and show as read-only text
    await page.fill("#simCourseSearch", "E2E-MATH");
    await page.selectOption("#simCourse", "E2E-MATH");
    await expect(page.locator("#simCreditsText")).toHaveText("3");
    await page.selectOption("#simGrade", "2");
    await page.click("#simSave");
    await expect(rows(page)).toHaveCount(1);
    const row = rows(page).first();
    await expect(row).toContainText("E2E-MATH");
    await expect(row).toContainText("E2E Calculus");
    await expect(row).toContainText("3 หน่วยกิต");
    await expect(row).toContainText("เกรดกรอกโดยนักศึกษา ยังไม่ได้ยืนยันกับมหาวิทยาลัย");

    // the picked course is gone from the dropdown
    await page.fill("#simCourseSearch", "E2E-");
    await expect(courseOptions(page)).toHaveCount(2);
    await expect(page.locator("#simCourse")).not.toContainText("E2E-MATH");

    // editing keeps the row's own course selectable; only the grade changes
    await row.locator(".sim-edit").click();
    await expect(page.locator("#simCourse")).toHaveValue("E2E-MATH");
    await expect(page.locator("#simCreditsText")).toHaveText("3");
    await expect(page.locator("#simCancel")).toBeVisible();
    await page.selectOption("#simGrade", "4");
    await page.click("#simSave");
    await expect(rows(page).first()).toContainText("A (4)");
    await expect(rows(page)).toHaveCount(1);
    await expect(page.locator("#simCancel")).toBeHidden();

    page.once("dialog", (d) => d.accept());
    await rows(page).first().locator(".sim-delete").click();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-courses");
    // deleting frees the course again
    await page.fill("#simCourseSearch", "E2E-MATH");
    await expect(courseOptions(page)).toHaveCount(1);
  });

  test("2b. a course deactivated by Admin leaves the dropdown, but the existing row stays with a badge and still counts", async ({ page }) => {
    await openSim(page);
    await addCourse(page, "E2E-ART", "3", 1);
    await expect(rows(page).first()).not.toContainText("วิชานี้ถูกปิดโดยผู้ดูแลระบบ");

    await db.collection("courseCatalog").doc("E2E-ART").update({ status: "inactive" });
    await page.reload();
    await selectSimTab(page); // a reload goes back to the first tab
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("E2E-ART");
    await expect(rows(page).first().locator(".badge.warn")).toHaveText("วิชานี้ถูกปิดโดยผู้ดูแลระบบ");
    await expect(page.locator("#simMean")).toHaveText("3.00");
    await page.fill("#simCourseSearch", "E2E-ART");
    await expect(courseOptions(page)).toHaveCount(0);

    // the grade of that row is still editable
    await rows(page).first().locator(".sim-edit").click();
    await expect(page.locator("#simCourse")).toHaveValue("E2E-ART");
    await page.selectOption("#simGrade", "2");
    await page.click("#simSave");
    await expect(page.locator("#simMean")).toHaveText("2.00");
    await expect(rows(page).first()).toContainText("วิชานี้ถูกปิดโดยผู้ดูแลระบบ");
  });

  test("2c. credits follow the catalog; the form rejects an empty selection", async ({ page }) => {
    await openSim(page);
    await page.selectOption("#simGrade", "3");
    await page.click("#simSave");
    await expect(page.locator("#simFormError")).toContainText("กรุณาเลือกวิชา");
    await expect(rows(page)).toHaveCount(0);

    await addCourse(page, "E2E-STAT", "3", 1);
    await expect(rows(page).first()).toContainText("4 หน่วยกิต");
    await db.collection("courseCatalog").doc("E2E-STAT").update({ credits: 6 });
    await page.reload();
    await expect(rows(page).first()).toContainText("6 หน่วยกิต");
  });

  test("3. threshold, what-if grades, expected grades are never saved", async ({ page }) => {
    await openSim(page);
    await expect(page.locator("#simThreshold")).toHaveText("2.50");
    await addCourse(page, "E2E-MATH", "2", 1);
    await addCourse(page, "E2E-STAT", "", 2);
    await addCourse(page, "E2E-ART", "", 3);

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
    await addCourse(page, "E2E-MATH", "0", 1);
    await addCourse(page, "E2E-STAT", "", 2);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "cannot-escape");
    await expect(page.locator("#simVerdict")).toContainText("5.00");
  });

  test("4b. safe-regardless: A, A and an open course, threshold 2.0", async ({ page }) => {
    await setGradeRule(2.0);
    await openSim(page);
    await expect(page.locator("#simThreshold")).toHaveText("2.00");
    await addCourse(page, "E2E-MATH", "4", 1);
    await addCourse(page, "E2E-ART", "4", 2);
    await addCourse(page, "E2E-STAT", "", 3);
    await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "safe-regardless");
  });

  test("5. no threshold set: no verdict against a threshold, nothing to type", async ({ page }) => {
    await setGradeRule(null);
    try {
      await openSim(page);
      await expect(page.locator("#simThreshold")).toHaveText("ยังไม่ได้ตั้งเกณฑ์");
      await addCourse(page, "E2E-MATH", "3", 1);
      await expect(page.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-threshold");
      await expect(page.locator("#simThreshold")).toHaveText("ยังไม่ได้ตั้งเกณฑ์");
      // the only input in the card is the course search box (credits are read-only text)
      await expect(page.locator("#simCard input")).toHaveCount(1);
      await expect(page.locator("#simCard input[id*=hreshold], #simCard [name*=hreshold]")).toHaveCount(0);
    } finally {
      await setGradeRule(BASE_RULE);
    }
  });

  test("6. duplicate, inactive and made-up values cannot be saved, even by calling the Backend directly", async ({ page }) => {
    await openSim(page);
    await addCourse(page, "E2E-MATH", "3", 1);

    // the same course cannot be picked twice (the UI hides it; the Backend refuses it too)
    const r = await page.evaluate(async () => {
      const { getFunctions, httpsCallable } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js");
      const { getApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
      const fns = getFunctions(getApp()); // same instance the page uses, already pointed at the emulator
      const out = {};
      for (const [k, data] of Object.entries({
        dup: { catalogCourseId: "E2E-MATH", grade: 2 },
        inactive: { catalogCourseId: "E2E-OLD", grade: 2 },
        missing: { catalogCourseId: "E2E-NOPE", grade: 2 },
      })) {
        try { await httpsCallable(fns, "saveMyCourse")(data); out[k] = "ok"; } catch (e) { out[k] = e.code; }
      }
      return out;
    });
    expect(r).toEqual({ dup: "functions/failed-precondition", inactive: "functions/failed-precondition", missing: "functions/not-found" });
    const snap = await db.collection("selfReportedCourses").where("learnerId", "==", STUDENT1).get();
    expect(snap.size).toBe(1);
  });

  test("7. student2 does not see student1's courses", async ({ page, browser }) => {
    await openSim(page, "student1");
    await addCourse(page, "E2E-MATH", "3", 1);

    const ctx = await browser.newContext();
    const p2 = await ctx.newPage();
    await openSim(p2, "student2");
    await expect(rows(p2)).toHaveCount(0);
    await expect(p2.locator("#simCourseList")).not.toContainText("E2E-MATH");
    // the course student1 picked is still free for student2
    await p2.fill("#simCourseSearch", "E2E-MATH");
    await expect(courseOptions(p2)).toHaveCount(1);
    await expect(p2.locator("#simVerdict")).toHaveAttribute("data-verdict", "no-courses");
    await ctx.close();
  });

  test("8. unreachable backend shows the unavailable notice, page keeps working", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route("**/listMyCourses", (r) => r.abort());
    await page.route("**/listCourseCatalog", (r) => r.abort());
    await page.route("**/getLearnerSituation", (r) => r.abort());
    await login(page, "student1", "/dashboard/");
    await selectSimTab(page);
    await expect(page.locator("#simUnavailable")).toBeVisible({ timeout: 20000 });
    await expect(page.locator("#simUnavailable")).toContainText("เชื่อมต่อระบบไม่ได้");
    await expect(page.locator("#simBody")).toBeHidden();
    await expect(page.locator("#who")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("9. Firestore document: source, learnerId, audit event", async ({ page }) => {
    const auditCount = async () =>
      (await db.collection("auditEvents").where("type", "==", "course_save").get()).size;
    const before = await auditCount();
    await openSim(page);
    await addCourse(page, "E2E-ART", "3", 1);

    const snap = await db.collection("selfReportedCourses").where("learnerId", "==", STUDENT1).get();
    expect(snap.size).toBe(1);
    const d = snap.docs[0].data();
    expect(d.source).toBe("self-reported");
    expect(d.learnerId).toBe(STUDENT1);
    expect(d.catalogCourseId).toBe("E2E-ART");
    expect("name" in d || "credits" in d).toBe(false); // name and credits live only in the catalog
    expect(d.grade).toBe(3);
    expect(await auditCount()).toBe(before + 1);
  });
});
