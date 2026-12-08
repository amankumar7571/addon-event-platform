// Hand-rolled SVG bar chart — no chart library.
export default function Chart({ data = [], label = 'Registrations per day' }) {
  if (!data.length) {
    return <p className="card-sub">No registrations yet — the chart will appear once people sign up.</p>;
  }
  const width = 640;
  const height = 220;
  const padL = 36;
  const padB = 28;
  const padT = 12;
  const max = Math.max(...data.map((d) => d.count), 1);
  const innerW = width - padL - 8;
  const innerH = height - padT - padB;
  const slot = innerW / data.length;
  const barW = Math.min(34, slot * 0.6);

  return (
    <div className="chart-wrap" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((f) => {
          const y = padT + innerH * (1 - f);
          const v = Math.round(max * f);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={width - 8} y2={y} stroke="#e3ddd2" strokeWidth="1" />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="11" fill="#6b6b76">{v}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.count / max) * innerH;
          const x = padL + i * slot + (slot - barW) / 2;
          const y = padT + innerH - h;
          const label = new Date(d.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
          return (
            <g key={d.date}>
              <rect x={x} y={y} width={barW} height={Math.max(h, 2)} rx="4" fill="#e11d48" />
              <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="#191923">
                {d.count}
              </text>
              {i % Math.ceil(data.length / 10) === 0 && (
                <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="11" fill="#6b6b76">
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
