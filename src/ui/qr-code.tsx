import createCode from "qrcode-generator";

/** Phones need this much white around the code, in squares. */
const MARGIN = 4;

/**
 * A link as a QR code. It is made here, never by another site, because the
 * link may hold a secret.
 */
export function QrCode({ link, label }: { link: string; label: string }) {
  // 0 finds the smallest size, and "M" still reads with a small stain.
  const code = createCode(0, "M");
  code.addData(link);
  code.make();
  const count = code.getModuleCount();
  const squares = [];
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (!code.isDark(row, column)) continue;
      squares.push(`M${column + MARGIN} ${row + MARGIN}h1v1h-1z`);
    }
  }
  const size = count + 2 * MARGIN;
  return (
    <svg
      className="qr-code"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={squares.join("")} fill="#000" />
    </svg>
  );
}
