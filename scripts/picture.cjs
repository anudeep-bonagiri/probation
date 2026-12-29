// Draws docs/media/wrongly-accused.png from data/numbers.json. Usage: PLAYWRIGHT=<path to playwright> node scripts/picture.cjs
const { chromium } = require(process.env.PLAYWRIGHT || "playwright"), fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, ".."), s = JSON.parse(fs.readFileSync(path.join(root, "data/numbers.json"), "utf8")).spent;
const font = (f) => fs.readFileSync(path.join(root, "node_modules", f)).toString("base64");
const rows = [["Still For Sale", s.today.falseAlarms], ["Its search, without AI", s.ownSearchNoModel.falseAlarms], ["Matching titles", s.titleMatching.falseAlarms]];
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:F;font-weight:400 700;src:url(data:font/woff2;base64,${font("@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2")})}
*{box-sizing:border-box;margin:0}body{width:1800px;height:1200px;padding:84px 100px 0;font-family:F;color:#23261f;background:#d9deda}
h1{font-size:112px;font-weight:540;letter-spacing:-.025em;line-height:1}
ol{list-style:none;padding:0;margin:56px -100px 0 0}
li{display:grid;grid-template-columns:540px 230px 1fr;align-items:center;height:250px}
b{font-size:54px;font-weight:540;line-height:1.05}em{font-style:normal;font-size:190px;font-weight:600;line-height:1;letter-spacing:-.04em;color:#b4231f}
div{display:flex;flex-wrap:wrap;align-content:center;gap:26px 14px;height:100%;padding-left:42px;background:radial-gradient(circle at 50% 42%,#7f8883 0 3.4px,#aeb6b1 4.2px 5px,transparent 5.8px) 0 21px/42px 41.666px}
i{position:relative;width:84px;height:84px;background:#b4231f;box-shadow:0 12px 14px -9px rgb(35 38 31/.7)}i:nth-child(odd){transform:rotate(-2.5deg)}i:nth-child(3n){transform:rotate(2deg)}i::before{content:"";position:absolute;left:50%;top:-12px;width:14px;height:26px;margin-left:-7px;border:4px solid #6d7571;border-top:0;border-radius:0 0 10px 10px}
p{padding-top:46px;font-size:46px;line-height:1.25}</style>
<h1>Items wrongly accused</h1><ol>${rows.map(([who, n]) => `<li><b>${who}</b><em>${n}</em><div>${"<i></i>".repeat(n)}</div></li>`).join("")}</ol>
<p>Out of ${s.nearMisses} items. It also found the most real recalls of the three: ${s.today.found} of ${s.finds}.</p>`;
(async () => { const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 1800, height: 1200 } }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200); await p.screenshot({ path: path.join(root, "docs/media/wrongly-accused.png") }); await b.close(); console.log(rows.map((r) => r.join(" ")).join(", ")); })();
