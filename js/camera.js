// The viewer's camera over the river. It only moves when someone drags it.
//
// Everything on the ground is first laid out for the straight-ahead view, then
// carried through here: screen point -> place on the ground -> the turned view.
// Turned to nothing, it gives back exactly what it was given.
//   turn: radians to the right.  tilt: radians higher (+) or lower (-) than usual.
export const LOOK_UP = -1.52; // straight up, and a little beyond at the top of the screen
export const LOOK_DOWN = 1.12;

export function makeCamera() {
  let W = 390,
    H = 700,
    h0 = 200, // where the horizon sits, looking straight ahead
    f = 525,
    zt = 2.4, // the spot on the river the camera circles
    e0 = 0.4,
    D = 2.6,
    turn = 0,
    tilt = 0,
    st = 0,
    ct = 1,
    sp = 0,
    cp = 1,
    X = 0,
    Z = 0,
    up = 1;
  const set = () => {
    // Looking up only tips your head back. Looking down lifts you over the river.
    const e = e0 + Math.max(tilt, -0.04),
      // The farther overhead you go, the higher you climb, so more comes into view.
      far = D * (1 + 0.7 * Math.max(0, tilt) ** 1.5),
      r = far * Math.cos(e);
    up = far * Math.sin(e);
    st = Math.sin(turn);
    ct = Math.cos(turn);
    sp = Math.sin(tilt);
    cp = Math.cos(tilt);
    X = -r * st;
    Z = zt - r * ct;
  };
  const cam = {
    size(w, h, horizon) {
      [W, H, h0] = [w, h, horizon];
      f = h * 0.75;
      zt = f / (h * 0.62 - h0);
      e0 = Math.atan(1 / zt);
      D = Math.hypot(1, zt);
      set();
    },
    aim(a, b) {
      turn = a;
      // From straight up to straight down.
      tilt = Math.max(LOOK_UP, Math.min(1.5 - e0, b));
      set();
    },
    get turned() {
      return Math.abs(turn) > 1e-4 || Math.abs(tilt) > 1e-4;
    },
    get turn() {
      return turn;
    },
    get tilt() {
      return tilt;
    },
    get f() {
      return f;
    },
    get horizon() {
      return h0 - f * Math.tan(tilt);
    },
    // A place on the ground, as [x, y, depth], or null when it's behind you.
    see(gx, gz, h = 0) {
      const dx = gx - X,
        dz = gz - Z,
        fw = dx * st + dz * ct,
        rt = dx * ct - dz * st,
        dn = up - h,
        d = fw * cp + dn * sp;
      if (d < 0.06) return null;
      return [W / 2 + (f * rt) / d, h0 + (f * (dn * cp - fw * sp)) / d, d];
    },
    // Straight-ahead screen point to a place on the ground.
    ground(x, y) {
      const z = f / Math.max(0.6, y - h0);
      return [((x - W / 2) * z) / f, z];
    },
    // Straight-ahead screen point to the turned view: [x, y, how much bigger, how deep].
    carry(x, y) {
      const z = f / Math.max(0.6, y - h0),
        p = cam.see(((x - W / 2) * z) / f, z);
      if (!p) return null;
      return [p[0], p[1], z / p[2], p[2]];
    },
    // A direction in the sky: how far right of ahead, how far above the horizon.
    // [x, y], or null when it's behind you.
    dir(az, al) {
      const a = az - turn,
        fw = Math.cos(a) * Math.cos(al),
        dn = -Math.sin(al),
        d = fw * cp + dn * sp;
      if (d < 0.12) return null;
      return [W / 2 + (f * Math.sin(a) * Math.cos(al)) / d, h0 + (f * (dn * cp - fw * sp)) / d];
    },
    // The direction in the sky behind a spot on screen: the reverse of dir.
    from(x, y) {
      const X = (x - W / 2) / f,
        Y = (y - h0) / f,
        fw = cp - Y * sp;
      return { az: turn + Math.atan2(X, fw), al: Math.atan2(-(sp + Y * cp), Math.hypot(X, fw)) };
    },
    // The direction you're looking in at a point along the horizon.
    az: (x) => turn + Math.atan(((x - W / 2) * cp) / f),
    // For the ground shader.
    get uniforms() {
      return { X, Z, up, st, ct, sp, cp, f, h0 };
    },
  };
  return cam;
}

// Fixed places around the sky dome, nearest to straight ahead first. A
// constellation is given one when it's made and keeps it.
export function skySpot(i) {
  // A low band that shows while you ride, and a higher one for looking up.
  const low = [0, -0.19, 0.195, -0.43, 0.44, 0.67, -0.68],
    high = [0.1, -0.16, 0.36, -0.42];
  if (i < 5) return { az: low[i], al: 0.145 + (i % 2 ? -0.012 : 0.012), big: i ? 0.145 : 0.21 };
  if (i < 9) return { az: high[i - 5], al: 0.42 + (i % 2) * 0.05, big: 0.17 };
  if (i < 11) return { az: low[i - 4], al: 0.15, big: 0.145 };
  // Then around behind, alternating sides and bands.
  const k = i - 11,
    side = k % 2 ? -1 : 1,
    step = Math.floor(k / 4),
    ring = Math.floor(k / 2) % 2;
  const az = 0.92 + step * 0.25;
  return {
    az: side * (((az - 0.92) % 2.1) + 0.92),
    al: (ring ? 0.44 : 0.15) + Math.floor(step / 9) * 0.3,
    big: 0.145,
  };
}
