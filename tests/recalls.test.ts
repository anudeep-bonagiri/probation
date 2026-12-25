import assert from "node:assert/strict";
import { test } from "node:test";
import { findCodes, parseRecall } from "../agent/recalls.ts";

const some = (Description: string) => parseRecall({ RecallNumber: "1", RecallDate: "2026-01-01", Title: "", Products: [{ Name: "x" }], Description }).someUnitsOnly;
test("a recall that covers only some units is read as one", () => {
  for (const s of ["Units where the first 4 digits of the serial number are between 5201-5542 are subject to the recall.", "The units have serial numbers that begin with four digits ranging from 2047 through 2307.", "Model Name/ Number Serial Number(s) or Range TRX150 (242830000177-250130000073)", "with serial numbers within ranges LT21091D180001 - LT22365D060025", "The recall does not apply to chair models sold after January 23, 2025.", "catalog number 2826-20 with a serial break identified with \"A\"", "Only units manufactured from April 2025 through January 2026 are included in this recall.", "helmets made prior to September 2021", "all LETTAN mirrors with a date stamp before and including 2105 (YYWW)", "This recall involves certain VINs of Model Year 2021-2024", "Only swings with a four-hole hook are included in this recall.", "The following model, product and serial numbers, located on the right side of the unit behind the tire, are included in this recall.", "axes (model U021AA00, serial numbers 17L 0000000 000 to 20F 9999999 999)", "The safes have the following serial range: SQC202121000 through SQC202247603.", "\"Replace by\" followed by a date ranging from 2034/June to 2034/October.", "can be found with codes 3021 to 0126 on the label", "bouncers manufactured in August, September, or October 2022"]) assert.equal(some(s), true, s);
});
test("a recall of every unit is not mistaken for one", () => {
  for (const s of ["All Rock 'n Play Sleepers are included in this recall.", "The bunk beds are made from cherry wood.", "Made in Brazil is printed on a label.", "The model number and serial number are printed on the bottom.", "Model CPSK300CC is printed on a label on the inside of the helmet."]) assert.equal(some(s), false, s);
});
test("codes a person can look for are kept, sizes and years are not", () => {
  assert.deepEqual(findCodes("model number BHC-001 or DR-HSH015, 15.7 inches, 30-inch, 125mg, sold in 2024, call 800-555-0100 or number 638-2772, serial LDW202103, made 03/2021"), ["BHC-001", "DR-HSH015", "LDW202103", "03/2021"]);
});
test("a notice that says it covers all of them is taken at its word", () => {
  const all = (Description: string, Name = "x") => parseRecall({ RecallNumber: "1", RecallDate: "2026-01-01", Title: "", Products: [{ Name }], Description }).saysAll;
  assert.equal(all("All Rock 'n Play Sleepers are included in this recall."), true);
  assert.equal(all("This recall involves all Ninja Foodi OP300 Series cookers. An additional code is not part of that model designation."), true);
  assert.equal(all("The swing has two seat positions.", "All models of Snuga Swings"), true);
  assert.equal(all("This recall involves all sizes of the mattress manufactured prior to October 2023."), false);
  assert.equal(all("This recall involves a gray chair."), false);
});
test("limits written as ids, serial tables or dates are never read as every unit", () => {
  const read = (Description: string) => parseRecall({ RecallNumber: "1", RecallDate: "2026-01-01", Title: "", Products: [{ Name: "x" }], Description });
  for (const s of [
    "\"DT Swiss ID\" followed by a 7-digit code. All wheels with DT Swiss ID code 2740000 or higher are affected by this recall.",
    "This recall involves all Razor Icon electric scooters with the following model and serial numbers. Model Numbers Serial Numbers (first 8 digits) 13110003 31EK30-01 or 31EK30-02",
    "All bottles with an expiration date before 10-07-2027 are included in this recall.",
    "This recall involves all tents with lot 22B and older.",
  ]) { const r = read(s); assert.equal(r.someUnitsOnly, true, s); assert.equal(r.saysAll, false, s); }
});
test("the limit itself is kept, word for word", () => {
  const r = parseRecall({ RecallNumber: "1", RecallDate: "2026-01-01", Title: "", Products: [{ Name: "x" }], Description: "This recall involves all sizes of LETTAN flat mirrors. The mirrors are frameless. LETTAN mirrors affected by this recall for repair now include: all LETTAN mirrors with a date stamp before and including 2105 (YYWW). The date stamp is located on the back of the mirror." });
  assert.deepEqual(r.limits, ["LETTAN mirrors affected by this recall for repair now include: all LETTAN mirrors with a date stamp before and including 2105 (YYWW)."]);
});
test("the press letterhead on old notices is left out", () => {
  const r = parseRecall({ RecallNumber: "98046", RecallDate: "1997-12-17", Title: "", Products: [{ Name: "x" }], Description: "Ceiling Fans Recalled by Acme NEWS from CPSC U.S. Consumer Product Safety Commission Office of Information and Public Affairs Washington, DC 20207 Note: Telephone number change FOR IMMEDIATE RELEASE Originally issued December 17, 1997, Revised February 4, 2005 Release # 98-046 Company Phone Number: (888) 336-6151 CPSC Consumer Hotline: (800) 638-2772 CPSC Media Contact: Mark Ross, (301) 504-7076 CPSC, Acme Announce Recall WASHINGTON, D.C. - Acme is recalling fans, model QT-80." });
  assert.equal(r.text, "Acme is recalling fans, model QT-80."); assert.deepEqual(r.codes, ["QT-80"]);
  assert.equal(parseRecall({ RecallNumber: "1", RecallDate: "2026-01-01", Title: "", Products: [{ Name: "x" }], Description: "This recall involves fans sold in Washington, D.C. - and online." }).text, "This recall involves fans sold in Washington, D.C. - and online.");
});
