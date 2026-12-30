import { useEffect, useRef, useState } from "react";

// Layout styles are inline on purpose, so the camera box can never blow up the form
// even if the stylesheet is not applied.
const camStyle = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "0.6rem",
  justifyItems: "center",
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  overflow: "hidden",
  padding: "0.9rem",
  border: "1.5px dashed rgba(15, 76, 92, 0.3)",
  borderRadius: 14,
};
const camViewStyle = {
  position: "relative",
  width: "100%",
  maxWidth: 260,
  aspectRatio: "4 / 3",
  borderRadius: 12,
  overflow: "hidden",
  background: "#0b1a20",
};
const mediaStyle = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
const camEmptyStyle = {
  position: "absolute",
  inset: 0,
  display: "grid",
  placeItems: "center",
  color: "rgba(255, 255, 255, 0.6)",
  fontSize: "0.85rem",
};
const camActionsStyle = { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0.5rem" };

// Live selfie capture. Camera only (no gallery upload), so the photo is always taken now.
// Calls onCapture(blob) when a photo is taken and onCapture(null) on retake.
// Note: browsers only allow the camera on https:// or http://localhost.
export default function LiveCapture({ onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const previewRef = useRef("");
  const [state, setState] = useState("idle"); // idle | live | captured
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const clearPreview = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    setPreview("");
  };

  // Turn the camera off when the form closes.
  useEffect(() => () => { stopCamera(); if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);

  // Attach the stream once the <video> element exists.
  useEffect(() => {
    if (state === "live" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [state]);

  const openCamera = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera is not available here. Open the site on https or localhost.");
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      setState("live");
    } catch {
      setError("Camera access was blocked. Allow the camera in your browser and try again.");
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopCamera();
        const url = URL.createObjectURL(blob);
        previewRef.current = url;
        setPreview(url);
        setState("captured");
        onCapture(blob);
      },
      "image/jpeg",
      0.85
    );
  };

  const retake = () => {
    clearPreview();
    onCapture(null);
    openCamera();
  };

  return (
    <div className="cam" style={camStyle}>
      <div className="cam-view" style={camViewStyle}>
        {state === "live" && <video ref={videoRef} playsInline muted style={{ ...mediaStyle, transform: "scaleX(-1)" }} />}
        {state === "captured" && <img src={preview} alt="Your live photo" style={mediaStyle} />}
        {state === "idle" && <span className="cam-empty" style={camEmptyStyle}>Camera is off</span>}
      </div>

      <div className="cam-actions" style={camActionsStyle}>
        {state === "idle" && <button type="button" className="btn btn-ghost btn-sm" onClick={openCamera}>Open camera</button>}
        {state === "live" && <button type="button" className="btn btn-solid btn-sm" onClick={capture}>Capture photo</button>}
        {state === "captured" && <button type="button" className="btn btn-ghost btn-sm" onClick={retake}>Retake</button>}
      </div>

      {error && <small className="field-error" role="alert">{error}</small>}
    </div>
  );
}