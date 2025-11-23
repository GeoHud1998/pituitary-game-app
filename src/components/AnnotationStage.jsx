import React, { useMemo, useCallback } from "react";
import {
  Stage,
  Layer,
  Line,
  Image as KonvaImage,
  Circle,
  Rect,
  Group,
  Text as KonvaText,
} from "react-konva";
import { containRect } from "../utils/contain";

export default function AnnotationStage({
  width,
  height,
  bgImage,
  videoSize,
  hasFrozen,
  aiShown,
  aiSellaPolyPoints = [],  // STAGE coords
  gtPolyPoints = [],       // STAGE coords
  points = [],             // STAGE coords (user)
  finished = false,
  confirmed = false,       // keeps dots draggable=false if true
  showAIConfidence = false,
  aiConfidenceText = null, // e.g. "76%"
  aiConfidenceValue = null, // number (0-100); used for colour
  onStageClick,
  onDragVertex,            // (index, vx, vy) in VIDEO coords – committed onDragEnd
  onClosePolygon,
}) {
  const isCoarse =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(pointer: coarse)").matches;
  const HANDLE_RADIUS = isCoarse ? 6 : 3;
  const HANDLE_HIT = isCoarse ? 18 : 1; // tight mouse hit area

  const placement = useMemo(() => {
    const vw = bgImage?.naturalWidth || bgImage?.width || videoSize?.vw || width;
    const vh = bgImage?.naturalHeight || bgImage?.height || videoSize?.vh || height;
    return containRect(width, height, vw, vh);
  }, [bgImage, videoSize, width, height]);

  const hasPoly = points.length >= 2;

  const closed = useMemo(() => {
    if (!hasPoly) return points;
    if (!finished) return points;
    const n = points.length;
    const fx = points[0], fy = points[1];
    const lx = points[n - 2], ly = points[n - 1];
    if (fx === lx && fy === ly) return points;
    return [...points, fx, fy];
  }, [points, hasPoly, finished]);

  // Colours
  const aiStroke = "rgba(30,64,175,0.95)";        // dark blue
  const aiFill = "transparent";;
  const baseStroke = "#ffffff";
  const userBlueStroke = "#60a5fa";               // light blue
  const userBlueFill = "rgba(96,165,250,0.15)";
  const userStroke = finished ? userBlueStroke : baseStroke;
  const userFill = finished ? userBlueFill : "rgba(255,255,255,0.0)";
  const dotFill = finished ? userBlueStroke : "#ffffff";
  const gtStroke = "#2ecc71";                     // green

  // Confidence colour (>=70 green; otherwise amber)
  const confFill = useMemo(() => {
    if (!showAIConfidence || aiConfidenceValue == null) return "#93c5fd"; // fallback light blue
    return aiConfidenceValue >= 70 ? "#22c55e" /* green-500 */ : "#f59e0b" /* amber-500 */;
  }, [showAIConfidence, aiConfidenceValue]);

  // Keep drag inside the letterboxed video frame
  const makeDragBound = useCallback(
    () => (pos) => {
      const { vw, vh } = videoSize || {};
      if (!vw || !vh) return pos;
      const { dx, dy, dw, dh } = containRect(width, height, vw, vh);
      const x = Math.max(dx, Math.min(pos.x, dx + dw));
      const y = Math.max(dy, Math.min(pos.y, dy + dh));
      return { x, y };
    },
    [videoSize, width, height]
  );

  const handleDragEnd = useCallback(
    (i) => (evt) => {
      if (confirmed) return;
      const { x: sx, y: sy } = evt.target.position();
      const { vw, vh } = videoSize || {};
      if (!vw || !vh) return;
      const { dx, dy, dw, dh } = containRect(width, height, vw, vh);
      const vx = (sx - dx) * (vw / dw);
      const vy = (sy - dy) * (vh / dh);
      onDragVertex?.(i, vx, vy);
      document.body.style.cursor = "default";
    },
    [confirmed, videoSize, width, height, onDragVertex]
  );

  // Label position derived from AI polygon bbox (in STAGE coords)
  const aiLabelPos = useMemo(() => {
    if (!aiShown || !showAIConfidence || !aiSellaPolyPoints || aiSellaPolyPoints.length < 2) return null;
    let minX = Infinity, minY = Infinity;
    for (let i = 0; i < aiSellaPolyPoints.length; i += 2) {
      const x = aiSellaPolyPoints[i];
      const y = aiSellaPolyPoints[i + 1];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
    }
    if (!isFinite(minX) || !isFinite(minY)) return null;
    return { x: Math.max(6, minX + 6), y: Math.max(6, minY - 32) };
  }, [aiShown, showAIConfidence, aiSellaPolyPoints]);

  return (
    <Stage width={width} height={height} onMouseDown={onStageClick} onTouchStart={onStageClick}>
      {/* Background */}
      <Layer listening={false}>
        <Rect x={0} y={0} width={width} height={height} fill="#000" />
        {hasFrozen && bgImage && (
          <KonvaImage
            image={bgImage}
            x={placement.dx}
            y={placement.dy}
            width={placement.dw}
            height={placement.dh}
            listening={false}
          />
        )}
      </Layer>

      {/* Drawing */}
      <Layer>
        {/* Ground Truth */}
        {gtPolyPoints && gtPolyPoints.length > 0 && (
          <Line
            points={gtPolyPoints}
            stroke="#22c55e"   // normal green
            strokeWidth={4}
            closed={false}     // we'll close by repeating the first point in the array if needed
            lineCap="round"
            lineJoin="round"
            tension={0.25} 
          />
        )}


        {/* AI SELLA */}
        {aiShown && aiSellaPolyPoints.length >= 6 && (
          <Group listening={false}>
            <Line
              points={aiSellaPolyPoints}
              closed
              stroke={aiStroke}
              strokeWidth={2}
              lineJoin="round"
              lineCap="round"
            />
            <Line points={aiSellaPolyPoints} closed fill={aiFill} />
            {/* Confidence label (large, dynamic colour) */}
            {showAIConfidence && aiConfidenceText && aiLabelPos && (
              <KonvaText
                x={aiLabelPos.x}
                y={aiLabelPos.y}
                text={aiConfidenceText}
                fontSize={28}
                fontStyle="bold"
                fill={confFill}
                listening={false}
                shadowColor="rgba(0,0,0,0.6)"
                shadowBlur={6}
                shadowOffset={{ x: 0, y: 1 }}
              />
            )}
          </Group>
        )}

        {/* User polygon */}
        {hasPoly && (
          <Group>
            <Line
              points={closed}
              closed={finished}
              stroke={userStroke}
              strokeWidth={1.5}
              lineJoin="round"
              lineCap="round"
              listening={false}
            />
            {finished && <Line points={closed} closed fill={userFill} listening={false} />}

            {Array.from({ length: points.length / 2 }, (_, i) => {
              const x = points[2 * i];
              const y = points[2 * i + 1];
              return (
                <Circle
                  key={`pt-${i}-${x}-${y}`}
                  x={x}
                  y={y}
                  radius={HANDLE_RADIUS}
                  fill={dotFill}
                  stroke="#222"
                  strokeWidth={1}
                  hitStrokeWidth={HANDLE_HIT}
                  draggable={!confirmed}
                  dragBoundFunc={makeDragBound()}
                  onMouseEnter={() => (document.body.style.cursor = confirmed ? "default" : "grab")}
                  onMouseLeave={() => (document.body.style.cursor = "default")}
                  onDragStart={() => (document.body.style.cursor = "grabbing")}
                  onDragEnd={handleDragEnd(i)}
                  onClick={
                      i === 0 && !finished && !confirmed && (points.length / 2) >= 3
                        ? (e) => {
                            e.cancelBubble = true;        // don’t let Stage add a new point
                            onClosePolygon?.();
                          }
                        : undefined
                    }
                />
              );
            })}
          </Group>
        )}
      </Layer>
    </Stage>
  );
}

