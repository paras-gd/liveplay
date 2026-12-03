// Is the browser using the graphics card, or drawing everything in software?
//
// Hand tracking and the canvas overlay are both much faster on the graphics
// card. If Chrome's "Use graphics acceleration" setting is off, or the driver
// is blocked, WebGL still works but runs on the CPU through a software
// renderer (SwiftShader). It looks fine but is many times slower, so we
// check for it and adapt.

let cached = null;

export function getGraphicsInfo() {
  cached ??= inspect();
  return cached;
}

function inspect() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return { software: true, renderer: 'No WebGL 2' };
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      software: /swiftshader|llvmpipe|software|basic render/i.test(renderer),
      renderer: shortName(renderer),
    };
  } catch {
    return { software: true, renderer: 'Unknown' };
  }
}

// "ANGLE (Intel, Intel(R) UHD Graphics (0x0000A7A8) Direct3D11 ...)"
//   → "Intel(R) UHD Graphics"
function shortName(renderer) {
  const angle = renderer.match(/^ANGLE \([^,]+, (.+?)(?: \(0x[0-9a-f]+\))?(?: Direct3D| OpenGL| Metal|,|\)$)/i);
  return (angle ? angle[1] : renderer).trim();
}
