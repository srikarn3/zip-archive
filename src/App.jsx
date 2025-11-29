import ZipGame from "./ZipGame";

export default function App() {
  // sample level: N = 5 points, labels 1..5
  // kept within an 8x8 grid and placed so the player must connect them in order
  const size = 8;
  const points = [
    { r: 1, c: 1, label: 1 },
    { r: 1, c: 4, label: 2 },
    { r: 3, c: 4, label: 3 },
    { r: 4, c: 2, label: 4 },
    { r: 7, c: 6, label: 5 },
  ];

  function handleSolved(result) {
    // basic feedback when the level is solved
    // you can replace this with any behavior (navigate, load next level, etc.)
    alert(`Solved! Visited ${result.visitedCount}/${result.totalCells} cells.`);
    console.log('Solved result', result);
  }

  return (
    <div style={{ padding: 20 }}>
      <h1 style={{ marginTop: 0 }}>Zip Game — Sample Level (5 points)</h1>
      <p style={{ color: '#666' }}>Connect the numbered points in order (1 → 5). You cannot visit points out of order.</p>
      <ZipGame size={size} points={points} onSolved={handleSolved} />
    </div>
  );
}
