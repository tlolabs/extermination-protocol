export function hudLayout(
  width: number,
  height: number,
  scale: number,
  touch: boolean,
) {
  // Reserve enough width for both players' status rows alongside the map.
  const ui = Math.min(scale, width / 338, height / 264);
  const w = width / ui;
  const h = height / ui;
  const compact = w < 850 || h < 460;
  const margin = compact ? 10 : 24;
  const mapScale = compact ? 0.62 : 1;
  const mapX = w - margin - 154 * mapScale;
  const sideControls = touch && width >= 560;
  const bottom = touch && !sideControls ? 160 : 68;
  return {
    ui,
    compact,
    margin,
    mapScale,
    mapX,
    bossX: compact ? margin : w / 2,
    bossY: compact ? 96 : margin,
    radioX: w / 2,
    radioY: h - bottom / ui,
    radioWidth: (width - (sideControls ? 340 : 32)) / ui - 30,
  };
}

export function fieldZoom(
  width: number,
  height: number,
  dx: number,
  dy: number,
) {
  const separation = Math.hypot(dx, dy);
  const preferred = Math.min(1.03, Math.max(0.72, 1.04 - separation / 1300));
  const screen = Math.min(
    1,
    Math.max(0.5, width / 880),
    Math.max(0.5, height / 580),
  );
  const fit = Math.min(
    width / (Math.abs(dx) + 200),
    height / (Math.abs(dy) + 260),
  );
  return Math.min(preferred * screen, fit);
}
