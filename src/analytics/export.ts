import type { Result } from './analytics.worker'
export function csv(rows: object[]) {
  const keys = Object.keys(rows[0] ?? {})
  const cell = (v: unknown) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
  return [
    keys.map(cell).join(','),
    ...rows.map((row) => keys.map((k) => cell(Reflect.get(row, k))).join(',')),
  ].join('\r\n')
}
export function files(result: Result) {
  const { report: r, comparison } = result
  const meta = {
    experimentId: r.experimentId,
    runId: r.runId,
    datasetId: r.datasetId,
    run: r.run,
    version: r.version,
    seed: r.config.seed,
    controller: r.config.controller,
    tick: r.tick,
  }
  const summary = [
    '# EVOLVIA · รายงานการสังเกต',
    JSON.stringify(meta),
    'ตัวกรอง ' + JSON.stringify(r.filters),
    'จำนวนตัวอย่าง ' + r.obs.length + ' • ประวัติผู้ตายครบ ' + r.complete,
    'เวลาใช้ 30 รอบต่อวินาที • ค่ารายตัวสะสมถึงจุดสังเกต • อายุรอด Kaplan–Meier นับตัวที่ยังมีชีวิตเป็นข้อมูลตัดขวา',
    '## สถิติรายตัว',
    ...r.dictionary.map(
      (m, i) => '- ' + m.name + ' (' + m.unit + ') ' + JSON.stringify(r.stats[i]),
    ),
    '## ข้อสังเกตระดับโลก',
    ...r.insights.map((i) => JSON.stringify(i)),
    '## พฤติกรรม',
    'มาตรฐาน z-score • K-means++ seed 42 • ข้อมูลอย่างน้อย 30 รอบ',
    JSON.stringify({
      groups: r.profiles,
      variance: r.axes.map((a) => a.ratio),
      silhouette: r.model?.silhouette,
    }),
    '## ทดลองจับคู่',
    comparison ? JSON.stringify(comparison) : 'ไม่ได้รัน',
    'ความสัมพันธ์ไม่พิสูจน์เหตุผล สมาชิกโลกเดียวกันไม่เป็นอิสระ ช่วง bootstrap 95% ใช้คู่ Seed เป็นหน่วย ผล 5 คู่เป็นข้อมูลสำรวจ',
    '## การตั้งค่า',
    JSON.stringify(r.config),
  ].join('\n\n')
  return {
    'report.md': summary,
    'analysis.json': JSON.stringify(result, null, 2),
    'world.csv': csv(r.series.map((s) => ({ ...meta, ...s }))),
    'observations.csv': csv(
      r.obs.map(({ values, ...o }) => ({
        ...meta,
        ...o,
        ...Object.fromEntries(r.dictionary.map((m, i) => [m.id, values[i]])),
      })),
    ),
    'survival.csv': csv(r.km.map((s) => ({ ...meta, ...s }))),
  }
}
