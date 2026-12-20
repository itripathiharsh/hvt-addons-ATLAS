"use client";
import { useEffect, useRef, useState } from "react";
import { IconQr } from "@/components/Icons";

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/**
 * QR scanner using the phone's camera in the browser. Uses the native
 * BarcodeDetector where available (Chrome on Android), otherwise @zxing/browser.
 */
export function Scanner({ onResult }: { onResult: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"idle" | "starting" | "on" | "error">("idle");
  const [err, setErr] = useState("");
  const stopRef = useRef<() => void>(() => {});
  const last = useRef<{ t: string; at: number }>({ t: "", at: 0 });

  const emit = (t: string) => {
    const now = Date.now();
    if (t === last.current.t && now - last.current.at < 4000) return; // ignore repeats of the same pass
    last.current = { t, at: now };
    navigator.vibrate?.(60);
    onResult(t);
  };

  async function start() {
    setErr("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setState("error");
      setErr("The camera needs HTTPS (or localhost). Type the pass code below instead.");
      return;
    }
    setState("starting");
    try {
      const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      if (BD) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const det = new BD({ formats: ["qr_code"] });
        let alive = true;
        const loop = async () => {
          if (!alive) return;
          try {
            const codes = await det.detect(v);
            if (codes[0]?.rawValue) emit(codes[0].rawValue);
          } catch {
            /* frame not ready */
          }
          setTimeout(loop, 250);
        };
        loop();
        stopRef.current = () => {
          alive = false;
          stream.getTracks().forEach((t) => t.stop());
        };
      } else {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 250 });
        const controls = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current!, (res) => {
          if (res) emit(res.getText());
        });
        stopRef.current = () => controls.stop();
      }
      setState("on");
    } catch (e) {
      setState("error");
      setErr((e as Error).name === "NotAllowedError" ? "Camera permission was refused. Allow it in the browser, or type the code below." : "Couldn't start the camera. Type the pass code below instead.");
    }
  }

  function stop() {
    stopRef.current();
    stopRef.current = () => {};
    setState("idle");
  }

  useEffect(() => () => stopRef.current(), []);

  return (
    <div className="stack-sm">
      <div className="scanner">
        <video ref={video} playsInline muted style={{ display: state === "on" || state === "starting" ? "block" : "none" }} />
        {state === "on" && (<><div className="frame" /><div className="laser" /></>)}
        {state !== "on" && state !== "starting" && (
          <div className="scan-idle">
            <span className="reticle"><IconQr /></span>
            <b style={{ fontFamily: "var(--font-head)", fontSize: 17, fontWeight: 600 }}>Scan a visitor’s QR pass</b>
            <span className="tiny muted" style={{ maxWidth: 280 }}>{err || "Uses this device’s camera. Nothing to install."}</span>
          </div>
        )}
        {state === "starting" && <span className="tiny muted" style={{ position: "relative" }}>Starting camera…</span>}
      </div>
      {state === "on" || state === "starting" ? (
        <button className="btn btn-block btn-lg" onClick={stop}>Stop camera</button>
      ) : (
        <button className="btn btn-primary btn-block btn-lg" onClick={start}>Start camera</button>
      )}
    </div>
  );
}
