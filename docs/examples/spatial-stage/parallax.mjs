import { box, stage, text, video } from "./stage.mjs";

const cameraTarget = [0, 0.04, -1.9];
const front = [0, 0.75, 8.2];
const side = [5.1, 1.15, 7.1];

const set = [
  box("platform", [0, -1.25, -0.95], [12, 0.12, 6], "#293e59"),
  box("base", [0, -1.1, 1], [2.95, 0.26, 0.67], "#134b73"),
  box("screen", [0, -0.13, 1], [2.6, 1.75, 0.24], "#1686c0"),
  box("marker", [0, -0.17, -1.9], [1.24, 1.32, 0.77], "#e97528"),
  box("marker-stand", [0, -1, -1.9], [1.52, 0.27, 1], "#996133"),
];

function shot(id, title, duration, track, caption) {
  return stage({
    id, title, duration, background: "#101e33",
    view: { verticalFovDegrees: 43, camera: track.map(([frame, eye]) => ({ frame, eye, lookAt: cameraTarget })) },
    elements: [
      ...set,
      text("series", "视觉科普 / 视差", 112, 88, { size: 32, color: "#91d1ff" }),
      text("headline", "换个角度，就能看见吗？", 112, 139, { size: 64, weight: 700 }),
      text("observation", caption, 112, 934, { size: 42 }),
    ],
  });
}

export default video("挡板后的标记", [
  shot("front", "正面只见挡板", 30, [[0, front]], "正面看，蓝色挡板盖住了后面的标记。"),
  shot("move", "移动视点揭示标记", 42, [[0, front], [6, front], [35, side]], "保持两个物件不动，只改变视点。"),
  shot("side", "侧面停读", 60, [[0, side]], "挡板在近处，橙色标记在远处。"),
]);
