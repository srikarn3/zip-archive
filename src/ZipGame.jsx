// ZipGame.jsx
import React, { useState, useRef, useEffect } from "react";

/*
 Props:
   size: number (grid width/height, e.g. 8)
   points: [{r:0..size-1, c:0..size-1, label:1..N}] // label must match order
   onSolved?: function(result) // optional callback
 Usage:
   <ZipGame size={8} points={[{r:0,c:1,label:1},...]} />
*/

function cellKey(r, c) { return `${r},${c}`; }
function isAdjacent(a, b) {
  if (!a || !b) return false;
  const dr = Math.abs(a.r - b.r), dc = Math.abs(a.c - b.c);
  return (dr + dc) === 1; // 4-directional
}

export default function ZipGame({ size=8, points=[], onSolved }) {
  const [path, setPath] = useState([]); // array of {r,c}
  const [isDrawing, setIsDrawing] = useState(false);
  const [visitedSet, setVisitedSet] = useState(new Set());
  const visitedRef = useRef(new Set()); // mirror for immediate checks during pointer events
  const pendingRef = useRef(null); // holds the cell on pointerDown until a move starts
  const visitedLabelsRef = useRef(new Set()); // numeric labels seen so far
  const nextLabelRef = useRef(1); // next expected label to visit
  const [nextLabel, setNextLabel] = useState(1); // state mirror so renders update the highlight
  const [message, setMessage] = useState("");
  const svgRef = useRef(null);

  // map numeric label -> cell for quick check
  const labelToCell = {};
  points.forEach(p => { labelToCell[p.label] = { r: p.r, c: p.c }; });

  useEffect(() => {
    // reset if puzzle changes
    setPath([]);
    setVisitedSet(new Set());
    visitedRef.current = new Set();
    pendingRef.current = null;
    visitedLabelsRef.current = new Set();
    // initialize nextLabelRef to smallest label (usually 1) or 1 if none
    const labels = points.map(p => p.label).sort((a,b)=>a-b);
    nextLabelRef.current = labels.length ? labels[0] : 1;
    setNextLabel(nextLabelRef.current);
    setIsDrawing(false);
    setMessage("");
  }, [size, JSON.stringify(points)]);

  function getCellFromClientPos(x, y) {
    // Translate client coords -> grid cell
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const localX = x - rect.left;
    const localY = y - rect.top;
    const cellW = rect.width / size;
    const cellH = rect.height / size;
    let c = Math.floor(localX / cellW);
    let r = Math.floor(localY / cellH);
    if (r < 0) r = 0; if (r >= size) r = size-1;
    if (c < 0) c = 0; if (c >= size) c = size-1;
    return { r, c };
  }

  function handlePointerDown(e) {
    e.preventDefault();
    const pt = e.touches ? e.touches[0] : e;
    const cell = getCellFromClientPos(pt.clientX, pt.clientY);
    if (!cell) return;
    // If there is no current path, require the pointerDown to be on the expected start point
    if (path.length === 0) {
      const expected = nextLabelRef.current;
      const expectedPoint = points.find(p => p.label === expected);
      if (!expectedPoint || expectedPoint.r !== cell.r || expectedPoint.c !== cell.c) {
        setMessage(`You must start at point ${expected}.`);
        return;
      }
    }
    // don't start a new path immediately on click — record a pending start
    // and only start drawing when the user actually moves (drag).
    pendingRef.current = cell;
    setMessage("");
  }

  function handlePointerMove(e) {
    if (!isDrawing && !pendingRef.current) return;
    e.preventDefault();
    const pt = e.touches ? e.touches[0] : e;
    const cell = getCellFromClientPos(pt.clientX, pt.clientY);
    if (!cell) return;
    let last = path[path.length - 1];
    // if we had a pending start (pointerDown without move), begin drawing now
    if (!isDrawing && pendingRef.current) {
      const startCell = pendingRef.current;
      const kStart = cellKey(startCell.r, startCell.c);
      if (path.length === 0) {
        // no existing path — initialize as before
        setIsDrawing(true);
        setPath([startCell]);
        setVisitedSet(new Set([kStart]));
        visitedRef.current = new Set([kStart]);
        last = startCell;
        // if the start cell is a labeled point, ensure it's the expected first label
        const startLabel = points.find(p => p.r===startCell.r && p.c===startCell.c)?.label;
        if (startLabel !== undefined) {
          if (startLabel !== nextLabelRef.current) {
            // invalid start on a labeled cell
            setMessage(`You must start at point ${nextLabelRef.current}.`);
            // undo initialization
            setIsDrawing(false);
            setPath([]);
            setVisitedSet(new Set());
            visitedRef.current = new Set();
            return;
          } else {
            visitedLabelsRef.current.add(startLabel);
            nextLabelRef.current = startLabel + 1;
            setNextLabel(nextLabelRef.current);
          }
        }
      } else {
        const lastCell = path[path.length - 1];
        // only resume drawing if pointer-down was on the current path end
        if (lastCell.r === startCell.r && lastCell.c === startCell.c) {
          setIsDrawing(true);
          // continue with existing path; don't reset path/visited
          last = lastCell;
        } else {
          // pointer-down started somewhere else — don't begin drawing to avoid erasing
          pendingRef.current = null;
          return;
        }
      }
      setMessage("");
      // clear pending now that drawing (or resume) began
      pendingRef.current = null;
    }
    // only add when cell changes
    if (last && last.r === cell.r && last.c === cell.c) return;
    // handle revisits: allow backtracking only to the immediate previous cell (erase last step)
    const key = cellKey(cell.r, cell.c);
    if (visitedRef.current.has(key)) {
      const prevIndex = path.length - 2;
      if (prevIndex >= 0) {
        const prevCell = path[prevIndex];
        const prevKey = cellKey(prevCell.r, prevCell.c);
        // if the pointer moved back onto the previous cell, treat as backtrack/erase
        if (prevKey === key) {
          // remove last cell from path and visited sets
          const lastKey = cellKey(last.r, last.c);
          // if last cell was a labeled point, roll back visitedLabels and nextLabel
          const lastLabel = points.find(p => p.r===last.r && p.c===last.c)?.label;
          if (lastLabel !== undefined && visitedLabelsRef.current.has(lastLabel)) {
            visitedLabelsRef.current.delete(lastLabel);
            nextLabelRef.current = lastLabel;
            setNextLabel(nextLabelRef.current);
          }
          visitedRef.current.delete(lastKey);
          setPath(prev => prev.slice(0, prev.length - 1));
          setVisitedSet(s => { const n = new Set(s); n.delete(lastKey); return n; });
          setMessage("");
          return;
        }
      }
      // otherwise block revisits
      setMessage("Cannot revisit a cell.");
      return;
    }
    // enforce label ordering: cannot step onto a labeled point unless it's the next expected
    const keyToLabel = {};
    points.forEach(p => { keyToLabel[cellKey(p.r,p.c)] = p.label; });
    const cellLabel = keyToLabel[key];
    if (cellLabel !== undefined) {
      if (cellLabel !== nextLabelRef.current) {
        setMessage(`You must visit point ${nextLabelRef.current} next.`);
        return;
      }
    }
    // must be adjacent
    if (last && !isAdjacent(last, cell)) {
      // ignore non-adjacent moves
      return;
    }
    // append
    // update both the ref (synchronous) and state (for rendering)
    visitedRef.current.add(key);
    setPath(prev => {
      const next = [...prev, cell];
      setVisitedSet(s => { const n = new Set(s); n.add(key); return n; });
      return next;
    });
    // if this cell is the next labeled point, mark it visited and advance expectation
    if (cellLabel !== undefined) {
      visitedLabelsRef.current.add(cellLabel);
      nextLabelRef.current = cellLabel + 1;
      setNextLabel(nextLabelRef.current);
    }
  }

  function handlePointerUp(e) {
    // if drawing never started (click without drag), just clear pending and do nothing
    if (!isDrawing) {
      pendingRef.current = null;
      return;
    }
    setIsDrawing(false);
    pendingRef.current = null;
    validatePath();
  }

  function validatePath() {
    if (path.length === 0) {
      setMessage("Draw a path.");
      return;
    }
    // 1) Path must contain all numbered points in order
    // Build sequence of labels encountered in path (when path cell equals a labeled cell).
    const encountered = [];
    const seenLabels = new Set();
    path.forEach(cell => {
      for (const p of points) {
        if (p.r === cell.r && p.c === cell.c && !seenLabels.has(p.label)) {
          encountered.push(p.label);
          seenLabels.add(p.label);
        }
      }
    });

    // Reduce encountered to only the first time each label seen (we already prevented duplicates via seenLabels)
    // Check that encountered is exactly [1,2,...,N] as a subsequence in order:
    const expected = points.map(p => p.label).sort((a,b)=>a-b);
    let i=0, j=0;
    while(i<encountered.length && j<expected.length){
      if(encountered[i] === expected[j]) { i++; j++; }
      else i++; // skip extra labels if any (shouldn't)
    }
    if (j !== expected.length) {
      setMessage(`You must visit all numbered points in order (1 → ${expected[expected.length-1]}). Encountered: ${encountered.join(", ") || "none"}`);
      return;
    }

    // 2) Must visit every cell at least once
    const totalCells = size * size;
    const visitedCount = visitedSet.size;
    if (visitedCount < totalCells) {
      setMessage(`Path must visit every cell. Visited ${visitedCount}/${totalCells}.`);
      return;
    }

    // 3) Optionally: ensure path starts at label 1 and ends at label N.
    const start = path[0];
    const end = path[path.length-1];
    const startLabel = points.find(p => p.r===start.r && p.c===start.c)?.label ?? null;
    const endLabel = points.find(p => p.r===end.r && p.c===end.c)?.label ?? null;
    const minLabel = Math.min(...points.map(p=>p.label));
    const maxLabel = Math.max(...points.map(p=>p.label));
    if (startLabel !== minLabel || endLabel !== maxLabel) {
      setMessage(`Path should start at ${minLabel} and end at ${maxLabel}. (Currently starts at ${startLabel ?? 'empty'}, ends at ${endLabel ?? 'empty'})`);
      return;
    }

    // success
    setMessage("Solved! 🎉");
    if (onSolved) onSolved({ path, visitedCount, totalCells });
  }

  // helpers to draw SVG path lines
  function svgPathFromCells(cells, width, height) {
    if (!cells || cells.length===0) return "";
    const cellW = width / size, cellH = height / size;
    const center = (r,c) => `${c*cellW + cellW/2},${r*cellH + cellH/2}`;
    return cells.map((c,i) => center(c.r,c.c)).join(" ");
  }

  const gridSizePx = 500; // svg width/height; adapt for responsive later
  const cellSize = gridSizePx / size;

  return (
    <div>
      <div style={{ userSelect: "none", touchAction: "none" }}>
        <svg
          ref={svgRef}
          width={gridSizePx}
          height={gridSizePx}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
          style={{ border: "1px solid #ddd", background: "#fff" }}
        >
          {/* grid lines */}
          {[...Array(size+1)].map((_,i)=>(
            <line key={"h"+i} x1={0} y1={i*cellSize} x2={gridSizePx} y2={i*cellSize} stroke="#eee" />
          ))}
          {[...Array(size+1)].map((_,i)=>(
            <line key={"v"+i} x1={i*cellSize} y1={0} x2={i*cellSize} y2={gridSizePx} stroke="#eee" />
          ))}

          {/* numbered points */}
          {points.map(p => {
            const cx = p.c*cellSize + cellSize/2;
            const cy = p.r*cellSize + cellSize/2;
            const rad = Math.min(cellSize, cellSize) * 0.32;
            const isNext = p.label === nextLabel;
            return (
              <g key={`pt-${p.label}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={rad}
                  fill={isNext ? "#0070f3" : "#111"}
                  opacity={isNext ? 0.16 : 0.12}
                  stroke={isNext ? "#0070f3" : "none"}
                  strokeWidth={isNext ? Math.max(3, cellSize*0.06) : 0}
                />
                <text x={cx} y={cy+4} textAnchor="middle" fontSize={Math.max(10,cellSize*0.28)} fill={isNext ? "#fff" : "#111"} fontWeight="700">
                  {p.label}
                </text>
              </g>
            );
          })}

          {/* drawn path as polyline */}
          {path.length > 0 && (
            <polyline
              points={path.map(pc => {
                const x = pc.c*cellSize + cellSize/2;
                const y = pc.r*cellSize + cellSize/2;
                return `${x},${y}`;
              }).join(" ")}
              fill="none"
              stroke="#0070f3"
              strokeWidth={Math.max(4, cellSize*0.15)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.9}
            />
          )}

          {/* markers for visited cells (light overlay) */}
          {Array.from(visitedSet).map(k => {
            const [r,c]=k.split(",").map(Number);
            return (
              <rect key={"vis"+k}
                x={c*cellSize}
                y={r*cellSize}
                width={cellSize}
                height={cellSize}
                fill="#0070f3"
                opacity={0.06}
              />
            );
          })}
        </svg>
      </div>

      <div style={{ marginTop: 12 }}>
        <div style={{ marginBottom: 6 }}>
          <button onClick={() => {
            // reset path and visited cells
            setPath([]);
            setVisitedSet(new Set());
            visitedRef.current = new Set();
            // reset label tracking and pending state so drawing can start again
            visitedLabelsRef.current = new Set();
            const labels = points.map(p => p.label).sort((a,b)=>a-b);
            const start = labels.length ? labels[0] : 1;
            nextLabelRef.current = start;
            setNextLabel(start);
            pendingRef.current = null;
            setIsDrawing(false);
            setMessage("");
          }} style={{ marginRight: 8 }}>
            Reset
          </button>
          <button onClick={validatePath}>Check</button>
        </div>

        <div style={{ color: message.startsWith("Solved") ? "green" : "#333" }}>{message}</div>
        <div style={{ marginTop: 8, fontSize: 13, color: "#666" }}>
          Tips: drag to draw; path must be contiguous (up/down/left/right), start at 1 and end at N, and visit every cell at least once.
        </div>
      </div>
    </div>
  );
}
