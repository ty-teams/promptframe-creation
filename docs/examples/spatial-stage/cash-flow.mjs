import { box, stage, text, video } from "./stage.mjs";

// Fictional data. Both values use one unit and one baseline.
const amounts = [120, 180];
const maximum = Math.max(...amounts);
const baseline = -1.6;
const heights = amounts.map(amount => 2.65 * amount / maximum);
const difference = amounts[1] - amounts[0];
const signed = (value) => (value > 0 ? "+" : "") + value;
const percent = signed(Math.round(100 * difference / amounts[0]));

const camera = [{ frame: 0, eye: [0, 0, 8], lookAt: [0, 0, 0] }];
const chart = [
  box("baseline", [0, baseline - 0.03, 0], [7.4, 0.055, 0.12], "#a69788"),
  box("first-bar", [-2, baseline + heights[0] / 2, 0], [1.56, heights[0], 0.19], "#8e6463"),
  box("second-bar", [2, baseline + heights[1] / 2, 0], [1.56, heights[1], 0.19], "#ebaa4c"),
];
const accent = "#f1c471";
const labels = [
  text("title", "经营活动现金流净额", 116, 89, { size: 66, weight: 700 }),
  text("unit", "示例数据 / 单位：万元", 116, 174, { size: 34, color: "#e8c9ac" }),
  text("first-value", String(amounts[0]), 552, 414, { size: 54, weight: 700, span: 230 }),
  text("second-value", String(amounts[1]), 1250, 267, { size: 54, weight: 700, span: 230, color: accent }),
  text("first-quarter", "第一季度", 529, 842, { size: 36, span: 240 }),
  text("second-quarter", "第二季度", 1228, 842, { size: 36, span: 240 }),
];

function shot(id, title, duration, caption) {
  return stage({
    id, title, duration, background: "#2b2022",
    view: { verticalFovDegrees: 42, camera },
    elements: [...chart, ...labels, text("caption", caption, 116, 947, { size: 40, color: accent })],
  });
}

export default video("两个季度的现金流", [
  shot("compare", "先读同一口径下的两个数", 48, "先看同一单位下的两个季度。"),
  shot("read", "固定机位与基线，显示变化", 90, `第二季度变化：${signed(difference)} 万元（${percent}%）`),
]);
