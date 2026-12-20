// Grey placeholder blocks shown while data loads (instead of a blank "Loading...").
export const Skeleton = ({ h = 16, w = '100%', style }) => <span className="skeleton" style={{ height: h, width: w, ...style }} />;

export function TableSkeleton({ rows = 6, cols = 5 }) {
  return Array.from({ length: rows }, (_, r) => (
    <tr key={r}>{Array.from({ length: cols }, (_, c) => <td key={c}><Skeleton w={c === 0 ? '70%' : '90%'} /></td>)}</tr>
  ));
}

export function PageSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton h={28} w={180} style={{ marginBottom: 18 }} />
      <div className="cards">{[0, 1, 2, 3].map(i => <div className="stat" key={i}><Skeleton w="50%" /><Skeleton h={30} w="70%" /></div>)}</div>
      <div className="panel"><Skeleton h={160} /></div>
    </div>
  );
}
