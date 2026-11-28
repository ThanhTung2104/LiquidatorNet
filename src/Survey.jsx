import React, { useEffect, useMemo, useState } from "react";

const CONDITIONS = [
  { key: "co_so", label: "Cơ sở (gas = 2 USDC, Fl = 30.000 USDC)", gas: 2, flash: 30000, scarce: false },
  { key: "flash_han_che", label: "Flash hạn chế (gas = 2 USDC, Fl = 5.000 USDC)", gas: 2, flash: 5000, scarce: true },
  { key: "gas_cao", label: "Gas cao (gas = 160 USDC, Fl = 30.000 USDC)", gas: 160, flash: 30000, scarce: false },
];

const METRICS = [
  { key: "budget_b", label: "Ngân sách B (M1/M2: 90; M0: 0)", unit: "USDC", decimals: 2 },
  { key: "cap", label: "Trần hỗ trợ (cap)", unit: "USDC", decimals: 4 },
  { key: "eligible_count", label: "Đủ điều kiện N_A", unit: "người", decimals: 0 },
  { key: "registered", label: "Đăng ký nhận suất", unit: "người", decimals: 0 },
  { key: "used", label: "Thực dùng vốn Cr", unit: "người", decimals: 0 },
  { key: "spent", label: "Quỹ thực chi (spent)", unit: "USDC", decimals: 4 },
  { key: "processed", label: "Nợ xử lý (processed)", unit: "USDC", decimals: 4 },
  { key: "unsafe", label: "Thời gian mất an toàn (unsafe)", unit: "giây", decimals: 4 },
  { key: "gain", label: "Lợi ích mô hình rút gọn (gain)", unit: "USDC", decimals: 4 },
  { key: "reverts", label: "Số lượt revert (reverts)", unit: "lượt", decimals: 0 },
];

function parseCsvRows(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  if (lines.length < 2) return [];

  const splitLine = (line) => {
    const out = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === "," && !quoted) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line, idx) => {
    const vals = splitLine(line);
    const obj = { _id: idx + 1 };
    headers.forEach((h, i) => {
      const raw = vals[i] ?? "";
      const keepText = ["commit", "condition", "policy"].includes(h);
      const num = Number(raw);
      obj[h] = raw !== "" && !keepText && !Number.isNaN(num) ? num : raw;
    });
    return obj;
  });
}

function fmt(val, decimals = 4) {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return num.toLocaleString("vi-VN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function csvCell(v) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function Survey({ n = 30 }) {
  const [rows, setRows] = useState([]);
  const [agentCount, setAgentCount] = useState(n);
  const [firstSeed, setFirstSeed] = useState(1);
  const [seedCount, setSeedCount] = useState(20);
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [policyFilter, setPolicyFilter] = useState("ALL");
  const [seedFilter, setSeedFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [meta, setMeta] = useState({
    commit: "c1a82a3e2cb331cb04bd20a9a81f89461f5c4914",
    periodSec: 24,
    priceSchedule: "1.800 / 1.700 / 1.600 USDC/WETH tại 0 / 8 / 16 giây",
    source: "Chưa nạp dữ liệu",
  });

  useEffect(() => {
    setAgentCount(n);
  }, [n]);

  useEffect(() => {
    let alive = true;
    async function loadDefaultCsv() {
      try {
        const res = await fetch("/ket_qua_khao_sat/khao_sat_180_luot.csv");
        if (!res.ok) return;
        const text = await res.text();
        const parsed = parseCsvRows(text);
        if (alive && parsed.length > 0) {
          setRows(parsed);
          setMeta((prev) => ({
            ...prev,
            commit: parsed[0]?.commit || prev.commit,
            source: "ket_qua_khao_sat/khao_sat_180_luot.csv",
          }));
          setNotice(`Đã nạp ${parsed.length} dòng từ khao_sat_180_luot.csv.`);
        }
      } catch {
        // Khi chạy Vite dev riêng chưa phục vụ thư mục tĩnh, người dùng có thể bấm chạy API hoặc chọn CSV
      }
    }
    loadDefaultCsv();
    return () => {
      alive = false;
    };
  }, []);

  const runSurveyApi = async () => {
    setLoading(true);
    try {
      const all = [];
      for (const cond of CONDITIONS) {
        const res = await fetch("/api/survey", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            n: Number(agentCount),
            seed: Number(firstSeed),
            count: Number(seedCount),
            gas: cond.gas,
            scarce: cond.scarce,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} (${cond.key})`);
        }
        const payload = await res.json();
        const list = Array.isArray(payload) ? payload : payload.rows || payload.results || [];
        list.forEach((item, idx) => {
          all.push({
            _id: `${cond.key}_${idx}`,
            commit: meta.commit,
            condition: item.condition || cond.key,
            gas_usdc: item.gas ?? cond.gas,
            fl_usdc: item.flash ?? cond.flash,
            ...item,
          });
        });
      }
      setRows(all);
      setMeta((prev) => ({ ...prev, source: "POST /api/survey" }));
      setNotice(`Đã chạy và nạp ${all.length} dòng từ /api/survey.`);
    } catch (err) {
      setNotice(`Chưa gọi được /api/survey (${err.message}). Bạn có thể nạp file CSV khảo sát trực tiếp.`);
    } finally {
      setLoading(false);
    }
  };

  const onFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvRows(text);
    setRows(parsed);
    setMeta((prev) => ({
      ...prev,
      commit: parsed[0]?.commit || prev.commit,
      source: file.name,
    }));
    setNotice(`Đã nạp ${parsed.length} dòng từ ${file.name}.`);
  };

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (conditionFilter !== "ALL" && String(r.condition) !== conditionFilter) return false;
      if (policyFilter !== "ALL" && String(r.policy) !== policyFilter) return false;
      if (seedFilter.trim() !== "" && String(r.seed) !== seedFilter.trim()) return false;
      return true;
    });
  }, [rows, conditionFilter, policyFilter, seedFilter]);

  const summaryRows = useMemo(() => {
    const bucket = new Map();
    for (const r of filteredRows) {
      const cond = String(r.condition ?? "—");
      const pol = String(r.policy ?? "—");
      const k = `${cond}__${pol}`;
      if (!bucket.has(k)) {
        bucket.set(k, {
          condition: cond,
          policy: pol,
          count: 0,
          sums: Object.fromEntries(METRICS.map((m) => [m.key, 0])),
        });
      }
      const entry = bucket.get(k);
      entry.count += 1;
      for (const m of METRICS) {
        const v = Number(r[m.key]);
        if (!Number.isNaN(v)) entry.sums[m.key] += v;
      }
    }
    return Array.from(bucket.values()).map((entry) => ({
      condition: entry.condition,
      policy: entry.policy,
      count: entry.count,
      avg: Object.fromEntries(
        METRICS.map((m) => [m.key, entry.count > 0 ? entry.sums[m.key] / entry.count : 0])
      ),
    }));
  }, [filteredRows]);

  const exportRawCsv = () => {
    if (filteredRows.length === 0) return;
    const coreCols = [
      "commit",
      "condition",
      "gas_usdc",
      "fl_usdc",
      "seed",
      "policy",
      ...METRICS.map((m) => m.key),
    ];
    const extraCols = Object.keys(filteredRows[0]).filter(
      (k) => !coreCols.includes(k) && !k.startsWith("_")
    );
    const headers = [...coreCols, ...extraCols];

    const metaComment = [
      `# commit=${meta.commit}`,
      `# n=${agentCount}; first_seed=${firstSeed}; count=${seedCount}; period_seconds=${meta.periodSec}`,
      `# price_schedule=${meta.priceSchedule}`,
      `# note=Gia tri so tho; khong chia cho spent=0; gain la loi ich mo hinh rut gon`,
    ];

    const content = [
      ...metaComment,
      headers.map(csvCell).join(","),
      ...filteredRows.map((r) => headers.map((h) => csvCell(r[h])).join(",")),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `khao_sat_${conditionFilter}_${policyFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card stack" style={{ marginBottom: 16 }}>
      <div className="row spread">
        <h2>Khảo sát đa seed &amp; điều kiện (n = {agentCount} · Kỳ {meta.periodSec} giây)</h2>
        <div className="row">
          <button type="button" className="btn black" onClick={runSurveyApi} disabled={loading}>
            {loading ? "Đang chạy..." : "Chạy khảo sát qua API"}
          </button>
          <button type="button" className="btn" onClick={exportRawCsv} disabled={filteredRows.length === 0}>
            Xuất CSV ({filteredRows.length})
          </button>
        </div>
      </div>

      <small>
        Commit: <code>{meta.commit}</code> · Giá: {meta.priceSchedule} · Nguồn: {meta.source}
      </small>

      <div className="form">
        <label>
          Số người (n)
          <input
            type="number"
            min={1}
            max={30}
            value={agentCount}
            onChange={(e) => setAgentCount(Number(e.target.value) || 30)}
          />
        </label>
        <label>
          Seed bắt đầu
          <input
            type="number"
            min={0}
            value={firstSeed}
            onChange={(e) => setFirstSeed(Number(e.target.value) || 1)}
          />
        </label>
        <label>
          Số seed (count)
          <input
            type="number"
            min={1}
            max={100}
            value={seedCount}
            onChange={(e) => setSeedCount(Number(e.target.value) || 20)}
          />
        </label>
        <label>
          Điều kiện (gas, Fl)
          <select value={conditionFilter} onChange={(e) => setConditionFilter(e.target.value)}>
            <option value="ALL">Tất cả điều kiện</option>
            {CONDITIONS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chính sách
          <select value={policyFilter} onChange={(e) => setPolicyFilter(e.target.value)}>
            <option value="ALL">Tất cả (M0, M1, M2)</option>
            <option value="M0">M0</option>
            <option value="M1">M1</option>
            <option value="M2">M2</option>
          </select>
        </label>
        <label>
          Lọc theo seed
          <input
            type="number"
            value={seedFilter}
            onChange={(e) => setSeedFilter(e.target.value)}
            placeholder="1..20"
          />
        </label>
        <label>
          Nạp file CSV
          <input type="file" accept=".csv,text/csv" onChange={onFileChange} />
        </label>
      </div>

      {notice && <small>{notice}</small>}

      <h3>Bảng trung bình theo điều kiện và chính sách</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: 6, borderBottom: "1px solid #d1d5db" }}>Điều kiện</th>
              <th style={{ textAlign: "center", padding: 6, borderBottom: "1px solid #d1d5db" }}>Chính sách</th>
              <th style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #d1d5db" }}>Số lượt</th>
              {METRICS.map((m) => (
                <th key={m.key} style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #d1d5db" }}>
                  {m.key} ({m.unit})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summaryRows.length === 0 ? (
              <tr>
                <td colSpan={3 + METRICS.length} style={{ textAlign: "center", padding: 12 }}>
                  Chưa có dữ liệu khảo sát.
                </td>
              </tr>
            ) : (
              summaryRows.map((s) => (
                <tr key={`${s.condition}-${s.policy}`}>
                  <td style={{ padding: 6, borderBottom: "1px solid #e5e7eb" }}>{s.condition}</td>
                  <td style={{ textAlign: "center", padding: 6, borderBottom: "1px solid #e5e7eb" }}>{s.policy}</td>
                  <td style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #e5e7eb" }}>{s.count}</td>
                  {METRICS.map((m) => (
                    <td key={m.key} style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #e5e7eb" }}>
                      {fmt(s.avg[m.key], m.decimals)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h3>Bảng chi tiết từng lượt khảo sát</h3>
      <div style={{ overflowX: "auto", maxHeight: 360 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: 6, borderBottom: "1px solid #d1d5db" }}>Điều kiện</th>
              <th style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #d1d5db" }}>Seed</th>
              <th style={{ textAlign: "center", padding: 6, borderBottom: "1px solid #d1d5db" }}>Chính sách</th>
              <th style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #d1d5db" }}>gas (USDC)</th>
              <th style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #d1d5db" }}>flash (USDC)</th>
              {METRICS.map((m) => (
                <th key={m.key} style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #d1d5db" }}>
                  {m.key} ({m.unit})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={5 + METRICS.length} style={{ textAlign: "center", padding: 12 }}>
                  Không có dòng phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              filteredRows.map((r, idx) => (
                <tr key={r._id ?? idx}>
                  <td style={{ padding: 6, borderBottom: "1px solid #e5e7eb" }}>{r.condition}</td>
                  <td style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #e5e7eb" }}>{r.seed}</td>
                  <td style={{ textAlign: "center", padding: 6, borderBottom: "1px solid #e5e7eb" }}>{r.policy}</td>
                  <td style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #e5e7eb" }}>
                    {fmt(r.gas_usdc ?? r.gas, 0)}
                  </td>
                  <td style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #e5e7eb" }}>
                    {fmt(r.fl_usdc ?? r.flash, 0)}
                  </td>
                  {METRICS.map((m) => (
                    <td key={m.key} style={{ textAlign: "right", padding: 6, borderBottom: "1px solid #e5e7eb" }}>
                      {fmt(r[m.key], m.key === "gain" ? 4 : m.key === "unsafe" ? 2 : 0)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}