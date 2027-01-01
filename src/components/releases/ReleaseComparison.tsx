import { Card } from '../ui/Card';
import { pointChanges, type Release, versionLower } from '../../lib/releaseEditor';
import { ruleLabels } from '../../lib/gameReleases';

type Hero = Release['heroes'][number];
function points(h?: Hero) {
  return h ? h.setupPoints + ' SP' + (h.isEnabled ? '' : ' · Tắt') : '—';
}
export function ReleaseComparison({
  row,
  current,
  snapshot
}: {
  row: Release;
  current?: Release['release'];
  snapshot?: Release;
}) {
  const r = row.release,
    old = current;
  const changes = Object.entries(r.configuration).filter(([key, v]) => v !== old?.configuration[key]);
  const heroes = current && !snapshot ? [] : pointChanges(row, snapshot);
  return (
    <Card
      title="So sánh với luật đang áp dụng"
      description={
        old
          ? 'Đối chiếu ' + old.version + ' với ' + r.version + '.'
          : 'Bản đầu tiên. Kiểm tra toàn bộ giá trị trước khi phát hành.'
      }
    >
      {old && versionLower(r.minClientVersion, old.minClientVersion) && (
        <p role="alert" className="mb-3 text-gold-400">
          Bạn đang hạ phiên bản tối thiểu. Kiểm tra khả năng hỗ trợ luật mới trên client cũ.
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Thông số</th>
              <th>Đang áp dụng</th>
              <th>Phiên bản này</th>
              <th>Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Client tối thiểu</th>
              <td>{old?.minClientVersion ?? '—'}</td>
              <td>{r.minClientVersion}</td>
              <td>—</td>
            </tr>
            {changes.map(([key, v]) => {
              const previous = old?.configuration[key];
              return (
                <tr key={key}>
                  <th scope="row">{ruleLabels[key] ?? key}</th>
                  <td>{previous ?? '—'}</td>
                  <td>{v}</td>
                  <td>{previous == null ? 'Mới' : (v > previous ? '+' : '') + (v - previous)}</td>
                </tr>
              );
            })}
            {heroes.map(({ id, before, after }) => (
              <tr key={id}>
                <th scope="row">{after?.name ?? before?.name}</th>
                <td>{points(before)}</td>
                <td>{points(after)}</td>
                <td>
                  {!before
                    ? 'Mới'
                    : !after
                      ? 'Đã bỏ'
                      : (after.setupPoints > before.setupPoints ? '+' : '') +
                        (after.setupPoints - before.setupPoints)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="my-3 text-sm text-ink-muted">
        {changes.length} thông số luật và {current && !snapshot ? 'chưa rõ số' : heroes.length} tướng thay đổi.
        Điểm đội hình sẽ đồng bộ vào danh mục khi phát hành.
      </p>
    </Card>
  );
}
