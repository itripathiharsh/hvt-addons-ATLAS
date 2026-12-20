import QRCode from "qrcode";

/** An inline SVG QR code (server-side; no client library needed to show it). */
export async function qrSvg(text: string, opts: { dark?: string; margin?: number } = {}) {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: opts.margin ?? 1, color: { dark: opts.dark ?? "#0F1524", light: "#FFFFFF00" } });
}
