type Connection = {
  saveData?: boolean;
  effectiveType?: string;
};

export type DeviceCapabilities = {
  reduceMotion: boolean;
  coarsePointer: boolean;
  saveData: boolean;
  slowNetwork: boolean;
  narrow: boolean;
  memory?: number;
  cores: number;
  /** A phone-sized device that cannot carry a live scene: static fallback. */
  lowPower: boolean;
  webgl: boolean;
  softwareGL: boolean;
  canHeavy: boolean;
  canParallax: boolean;
};

function probeGL() {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { webgl: false, software: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info
      ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "")
      : String(gl.getParameter(gl.RENDERER) ?? "");
    const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { webgl: true, software };
  } catch {
    return { webgl: false, software: false };
  }
}

export function detectCapabilities(userReduce = false): DeviceCapabilities {
  const reduceMotion =
    userReduce || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  const saveData = Boolean(connection?.saveData);
  const slowNetwork = ["slow-2g", "2g"].includes(connection?.effectiveType ?? "");
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const cores = Math.max(1, navigator.hardwareConcurrency || 4);
  const narrow = window.innerWidth < 768;
  const gl = probeGL();
  const webgl = gl.webgl;
  const softwareGL = gl.software;
  const canParallax = !reduceMotion && !coarsePointer && !narrow && !saveData;
  const canHeavy =
    webgl &&
    canParallax &&
    !slowNetwork &&
    (memory === undefined || memory >= 4) &&
    window.innerWidth >= 900;
  // Hardware, not guesses: a four-core phone carrying two gigabytes gets the
  // low tier and a static fallback rather than a 3D scene it will crawl on.
  const lowPower = cores <= 4 || (memory !== undefined && memory <= 2);

  return {
    reduceMotion,
    coarsePointer,
    saveData,
    slowNetwork,
    narrow,
    memory,
    cores,
    lowPower,
    webgl,
    softwareGL,
    canHeavy,
    canParallax,
  };
}
