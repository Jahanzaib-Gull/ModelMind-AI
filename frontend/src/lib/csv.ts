export interface ParsedColumnStats {
  name: string;
  kind: "numeric" | "categorical";
  nonNullCount: number;
  missingCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  stdDev?: number;
  histogram?: { bin: string; count: number }[];
  topValues?: { label: string; count: number }[];
  sampleValues: string[];
}

export interface CorrelationMatrix {
  columns: string[];
  values: number[][];
}

export interface ParsedDataset {
  headers: string[];
  rows: Record<string, string>[];
  totalRowCount: number;
  columnStats: Record<string, ParsedColumnStats>;
  correlation: CorrelationMatrix;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function splitCsvRecords(text: string): string[] {
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      if (current.trim().length > 0) lines.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) lines.push(current);
  return lines;
}

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function computeHistogram(values: number[], binCount = 8): { bin: string; count: number }[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [{ bin: min.toFixed(1), count: values.length }];
  }
  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);
  for (const val of values) {
    const idx = Math.min(binCount - 1, Math.floor((val - min) / width));
    counts[idx]++;
  }
  return counts.map((count, i) => {
    const start = min + i * width;
    const end = start + width;
    const label =
      Math.abs(max) >= 1000
        ? `${Math.round(start)}–${Math.round(end)}`
        : `${start.toFixed(1)}–${end.toFixed(1)}`;
    return { bin: label, count };
  });
}

function pearson(xs: number[], ys: number[]): number {
  const pairs: [number, number][] = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) {
      pairs.push([xs[i], ys[i]]);
    }
  }
  if (pairs.length < 2) return 0;
  const n = pairs.length;
  const meanX = pairs.reduce((s, [x]) => s + x, 0) / n;
  const meanY = pairs.reduce((s, [, y]) => s + y, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den === 0 ? 0 : Number((num / den).toFixed(3));
}

export async function analyzeCsvFile(file: File, maxRows = 5000): Promise<ParsedDataset> {
  const text = await file.text();
  const lines = splitCsvRecords(text);
  if (lines.length === 0) {
    return { headers: [], rows: [], totalRowCount: 0, columnStats: {}, correlation: { columns: [], values: [] } };
  }

  const headers = parseCsvLine(lines[0]).map((h, i) => h || `column_${i + 1}`);
  const totalRowCount = Math.max(0, lines.length - 1);
  const sampleLines = lines.slice(1, maxRows + 1);
  const rows: Record<string, string>[] = sampleLines.map((line) => {
    const cells = parseCsvLine(line);
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = cells[idx] ?? "";
    });
    return record;
  });

  const columnStats: Record<string, ParsedColumnStats> = {};
  const numericArrays: Record<string, number[]> = {};

  for (const col of headers) {
    const rawValues = rows.map((r) => r[col] ?? "");
    const nonEmpty = rawValues.filter((v) => v !== "" && v.toLowerCase() !== "na" && v.toLowerCase() !== "null" && v.toLowerCase() !== "nan");
    const missingCount = rawValues.length - nonEmpty.length;
    const parsedNums = nonEmpty.map((v) => Number(v));
    const isNumeric = nonEmpty.length > 0 && parsedNums.every((n) => Number.isFinite(n));
    const uniqueSet = new Set(nonEmpty);

    if (isNumeric) {
      const sorted = [...parsedNums].sort((a, b) => a - b);
      const mean = parsedNums.reduce((a, b) => a + b, 0) / parsedNums.length;
      const variance = parsedNums.reduce((a, b) => a + (b - mean) ** 2, 0) / parsedNums.length;
      columnStats[col] = {
        name: col,
        kind: "numeric",
        nonNullCount: nonEmpty.length,
        missingCount,
        uniqueCount: uniqueSet.size,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        mean,
        median: computeMedian(sorted),
        stdDev: Math.sqrt(variance),
        histogram: computeHistogram(parsedNums),
        sampleValues: nonEmpty.slice(0, 5),
      };
      numericArrays[col] = rawValues.map((v) => {
        if (v === "" || v.toLowerCase() === "na" || v.toLowerCase() === "null") return Number.NaN;
        const num = Number(v);
        return Number.isFinite(num) ? num : Number.NaN;
      });
    } else {
      const counts = new Map<string, number>();
      for (const v of nonEmpty) {
        counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      const topValues = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([label, count]) => ({ label, count }));
      columnStats[col] = {
        name: col,
        kind: "categorical",
        nonNullCount: nonEmpty.length,
        missingCount,
        uniqueCount: uniqueSet.size,
        topValues,
        sampleValues: nonEmpty.slice(0, 5),
      };
    }
  }

  const numericCols = Object.keys(numericArrays).slice(0, 10);
  const correlationValues = numericCols.map((c1) =>
    numericCols.map((c2) => (c1 === c2 ? 1 : pearson(numericArrays[c1], numericArrays[c2])))
  );

  return {
    headers,
    rows,
    totalRowCount,
    columnStats,
    correlation: { columns: numericCols, values: correlationValues },
  };
}
