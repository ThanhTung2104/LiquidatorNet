import React, {useState} from 'react';

export default function S0Check({config}) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const {scenario, collateral, debt, price} = config;
  const standard = scenario === 'S0' && collateral === 10 && debt === 15000 && price === 1800;

  async function check() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch('/api/s0', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({scenario, collateral, debt, price})
      });
      if (!response.ok) throw new Error();
      setResult((await response.json()).results);
    } catch {
      setError('Chưa lấy được kết quả. Kiểm tra terminal FastAPI ở cổng 8000 và khởi động lại Vite.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-live="polite">
    <h2>Đối chiếu khoản vay S0</h2>
    {!standard && <p>Chọn Khôi phục mặc định để đối chiếu bộ số chuẩn.</p>}
    <button className="btn black" disabled={busy || !standard} onClick={check}>
      {busy ? 'Đang tính…' : 'Kiểm tra S0'}
    </button>
    {error && <p role="alert">{error}</p>}
    {result && Object.entries(result).map(([label, value]) =>
      <div className="line" key={label}>{label}<b>{value.toLocaleString('vi-VN', {maximumFractionDigits:6})}</b></div>)}
  </section>;
}
