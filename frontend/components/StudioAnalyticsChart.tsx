"use client";

import React, { useMemo, useState } from "react";
import { StudioAnalyticsTimelinePoint } from "@/lib/api";

export type ChartMetricMode = "views" | "engagement";

interface StudioAnalyticsChartProps {
  timeline: StudioAnalyticsTimelinePoint[];
  mode: ChartMetricMode;
  showWatchEvents?: boolean;
}

function formatAxisDate(isoDay: string): string {
  const parts = isoDay.split("-").map(Number);
  if (parts.length !== 3) return isoDay;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default function StudioAnalyticsChart({
  timeline,
  mode,
  showWatchEvents = true,
}: StudioAnalyticsChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const chartStats = useMemo(() => {
    if (!timeline || timeline.length === 0) {
      return { maxVal: 4, hasAnyData: false };
    }

    let maxVal = 0;
    for (const point of timeline) {
      if (mode === "views") {
        maxVal = Math.max(
          maxVal,
          point.trackedViews,
          showWatchEvents ? point.watchEvents : 0
        );
      } else {
        maxVal = Math.max(maxVal, point.likes + point.comments);
      }
    }

    const hasAnyData = maxVal > 0;
    // Use readable integer Y-axis ceiling (minimum 4)
    const ceiling = Math.max(4, Math.ceil(maxVal * 1.15));
    return { maxVal: ceiling, hasAnyData };
  }, [timeline, mode, showWatchEvents]);

  if (!timeline || timeline.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#111318]/60 text-sm text-[#A1A1AA]">
        No date points available in the selected range.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const count = timeline.length;
  const stepX = plotWidth / count;
  const barWidth = Math.max(4, Math.min(26, stepX * (mode === "views" && showWatchEvents ? 0.38 : 0.62)));

  const yTicks = [
    0,
    Math.round(chartStats.maxVal * 0.5),
    chartStats.maxVal,
  ];

  // Pick evenly spaced X-axis labels so text never overlaps
  const labelStride = count <= 10 ? 1 : count <= 30 ? 4 : Math.ceil(count / 7);

  const hoveredPoint =
    hoveredIndex !== null && timeline[hoveredIndex] ? timeline[hoveredIndex] : null;

  return (
    <div className="space-y-3">
      {/* Legend & Hovered Readout Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {mode === "views" ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#8B5CF6] inline-block" />
                Tracked Views (ViewEvent)
              </span>
              {showWatchEvents && (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#A1A1AA]">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#EC4899] inline-block" />
                  Recorded Watch Events (WatchHistory)
                </span>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500 inline-block" />
                Likes
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-500 inline-block" />
                Comments
              </span>
            </>
          )}
        </div>

        <div className="min-h-5 text-xs font-medium text-zinc-300">
          {hoveredPoint ? (
            <span>
              <strong>{formatAxisDate(hoveredPoint.date)}:</strong>{" "}
              {mode === "views"
                ? `${hoveredPoint.trackedViews.toLocaleString()} tracked views${
                    showWatchEvents
                      ? ` • ${hoveredPoint.watchEvents.toLocaleString()} watch events`
                      : ""
                  }`
                : `${hoveredPoint.likes.toLocaleString()} likes • ${hoveredPoint.comments.toLocaleString()} comments`}
            </span>
          ) : (
            <span className="text-zinc-400">Hover or focus any bar for exact daily counts</span>
          )}
        </div>
      </div>

      {/* SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={
            mode === "views"
              ? "Daily tracked views and recorded watch events chart"
              : "Daily likes and comments engagement chart"
          }
          className="w-full min-w-[460px] h-56 sm:h-64 select-none"
        >
          {/* Horizontal gridlines and Y-axis labels */}
          {yTicks.map((tick, idx) => {
            const y = padTop + plotHeight - (tick / chartStats.maxVal) * plotHeight;
            return (
              <g key={`${tick}-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-white/[0.08]"
                  strokeDasharray={tick === 0 ? undefined : "4 4"}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#A1A1AA] text-[10px] font-medium"
                >
                  {tick.toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* Bars per calendar day */}
          {timeline.map((point, idx) => {
            const centerX = padLeft + idx * stepX + stepX / 2;
            const isHovered = hoveredIndex === idx;

            if (mode === "views") {
              const primaryH =
                (point.trackedViews / chartStats.maxVal) * plotHeight;
              const secondaryH = showWatchEvents
                ? (point.watchEvents / chartStats.maxVal) * plotHeight
                : 0;

              const primaryX = showWatchEvents
                ? centerX - barWidth - 1
                : centerX - barWidth / 2;
              const secondaryX = centerX + 1;

              return (
                <g
                  key={point.date}
                  tabIndex={0}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocus={() => setHoveredIndex(idx)}
                  onBlur={() => setHoveredIndex(null)}
                  className="cursor-pointer outline-none"
                >
                  {/* Hover column highlight */}
                  <rect
                    x={padLeft + idx * stepX}
                    y={padTop}
                    width={stepX}
                    height={plotHeight}
                    fill="currentColor"
                    className={
                      isHovered
                        ? "text-white/[0.06]"
                        : "text-transparent"
                    }
                  />

                  {/* Tracked Views bar */}
                  <rect
                    x={primaryX}
                    y={padTop + plotHeight - Math.max(primaryH, point.trackedViews > 0 ? 3 : 0)}
                    width={barWidth}
                    height={Math.max(primaryH, point.trackedViews > 0 ? 3 : 0)}
                    rx={2}
                    className={
                      isHovered
                        ? "fill-[#A78BFA]"
                        : "fill-[#8B5CF6]"
                    }
                  >
                    <title>
                      {`${point.date}: ${point.trackedViews} tracked views`}
                    </title>
                  </rect>

                  {/* WatchHistory Watch Events bar */}
                  {showWatchEvents && (
                    <rect
                      x={secondaryX}
                      y={padTop + plotHeight - Math.max(secondaryH, point.watchEvents > 0 ? 3 : 0)}
                      width={barWidth}
                      height={Math.max(secondaryH, point.watchEvents > 0 ? 3 : 0)}
                      rx={2}
                      className={
                        isHovered
                          ? "fill-[#F472B6]"
                          : "fill-[#EC4899]/85"
                      }
                    >
                      <title>
                        {`${point.date}: ${point.watchEvents} recorded watch events`}
                      </title>
                    </rect>
                  )}

                  {/* X-axis tick label */}
                  {(idx % labelStride === 0 || idx === count - 1) && (
                    <text
                      x={centerX}
                      y={height - 10}
                      textAnchor="middle"
                      className="fill-[#A1A1AA] text-[10px]"
                    >
                      {formatAxisDate(point.date)}
                    </text>
                  )}
                </g>
              );
            }

            // Stacked Engagement Bars (Likes + Comments)
            const likesH = (point.likes / chartStats.maxVal) * plotHeight;
            const commentsH = (point.comments / chartStats.maxVal) * plotHeight;
            const barX = centerX - barWidth / 2;

            return (
              <g
                key={point.date}
                tabIndex={0}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(idx)}
                onBlur={() => setHoveredIndex(null)}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={padLeft + idx * stepX}
                  y={padTop}
                  width={stepX}
                  height={plotHeight}
                  fill="currentColor"
                  className={
                    isHovered
                      ? "text-white/[0.06]"
                      : "text-transparent"
                  }
                />
                {/* Likes segment (bottom) */}
                <rect
                  x={barX}
                  y={padTop + plotHeight - likesH}
                  width={barWidth}
                  height={likesH}
                  rx={2}
                  className="fill-emerald-500/90"
                >
                  <title>{`${point.date}: ${point.likes} likes`}</title>
                </rect>
                {/* Comments segment (stacked on top) */}
                <rect
                  x={barX}
                  y={padTop + plotHeight - likesH - commentsH}
                  width={barWidth}
                  height={commentsH}
                  rx={2}
                  className="fill-amber-500/90"
                >
                  <title>{`${point.date}: ${point.comments} comments`}</title>
                </rect>

                {(idx % labelStride === 0 || idx === count - 1) && (
                  <text
                    x={centerX}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-[#A1A1AA] text-[10px]"
                  >
                    {formatAxisDate(point.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

