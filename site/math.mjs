export function pairError(trace, frequencies, m, n, j, theta) {
  const read = (p) => [
    trace[(p * frequencies + j) * 2],
    trace[(p * frequencies + j) * 2 + 1],
  ];
  const a = read(m),
    b = read(n),
    angle = (n - m) * theta;
  const re = a[0] * b[0] + a[1] * b[1] - Math.cos(angle);
  const im = a[0] * b[1] - a[1] * b[0] - Math.sin(angle);
  const error = Math.hypot(re, im);
  return {
    m,
    n,
    frequency: j,
    theta,
    a,
    b,
    ideal: [Math.cos(angle), Math.sin(angle)],
    relative: [re + Math.cos(angle), im + Math.sin(angle)],
    delta: [re, im],
    error,
    normDrift: Math.max(
      Math.abs(Math.hypot(...a) - 1),
      Math.abs(Math.hypot(...b) - 1),
    ),
    q: [1, 0],
    k: error ? [re / error, -im / error] : [1, 0],
  };
}
