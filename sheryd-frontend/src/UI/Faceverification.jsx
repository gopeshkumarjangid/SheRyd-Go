import * as faceapi from "@vladmandic/face-api";

let loaded = false;
export async function loadModels() {
  if (loaded) return;
  await Promise.all([
    faceapi.nets.ssdMobilenetv1.loadFromUri("/models"),
    faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
    faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    faceapi.nets.ageGenderNet.loadFromUri("/models"),
  ]);
  loaded = true;
}

// selfieEl, idEl = <img> ya <video> elements
export async function verifyCaptainFace(selfieEl, idEl) {
  await loadModels();
  const run = (el) =>
    faceapi.detectSingleFace(el).withFaceLandmarks().withFaceDescriptor().withAgeAndGender();

  const [selfie, idPhoto] = await Promise.all([run(selfieEl), run(idEl)]);
  if (!selfie || !idPhoto) return { ok: false, reason: "Chehra detect nahi hua" };

  if (selfie.gender !== "female" || selfie.genderProbability < 0.8)
    return { ok: false, reason: "Female verification fail" };

  const dist = faceapi.euclideanDistance(selfie.descriptor, idPhoto.descriptor);
  if (dist > 0.5) return { ok: false, reason: "Chehra ID se match nahi hua" };

  return { ok: true };
}