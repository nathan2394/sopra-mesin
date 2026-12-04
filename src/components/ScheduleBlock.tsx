import type { CSSProperties, MouseEventHandler, PointerEventHandler } from "react";
import { LockKeyhole, TriangleAlert } from "lucide-react";
import { formatDateTime, formatMonthDay, toJakartaDateTime, wibInputTime, wibStartOfDay } from "../utils/dateFormat";
import { t, useLanguage } from "../i18n";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

const formatClock = wibInputTime;

export function scheduleBlockGeometry(start: Date, end: Date, weekStart: Date) {
  const startDay = wibStartOfDay(start).getTime();
  // Intervals are end-exclusive: midnight belongs to the following day.
  const endDay = wibStartOfDay(end.getTime() - 1).getTime();
  const weekStartDay = wibStartOfDay(weekStart).getTime();
  const weekEndDay = weekStartDay + 6 * DAY_MS;
  const visibleStartDay = Math.max(startDay, weekStartDay);
  const visibleEndDay = Math.min(endDay, weekEndDay);
  const left = ((visibleStartDay - weekStartDay) / WEEK_MS) * 100;
  const width = Math.max(100 / 7, ((Math.floor((visibleEndDay - visibleStartDay) / DAY_MS) + 1) / 7) * 100);
  return { left, width };
}

export function scheduleBlockLabel(start: Date, end: Date, weekStart: Date) {
  const weekStartDay = wibStartOfDay(weekStart);
  const weekEnd = new Date(weekStartDay.getTime() + WEEK_MS);
  const visibleStart = start < weekStartDay ? weekStartDay : start;
  const visibleEnd = end > weekEnd ? weekEnd : end;
  const isMidnight = (date: Date) => toJakartaDateTime(date).slice(11, 19) === "00:00:00";
  const groupingEnd = isMidnight(visibleEnd) && visibleEnd.getTime() > visibleStart.getTime()
    ? new Date(visibleEnd.getTime() - 1)
    : visibleEnd;

  if (wibStartOfDay(visibleStart).getTime() === wibStartOfDay(groupingEnd).getTime()) {
    return `${formatMonthDay(visibleStart)}, ${formatClock(visibleStart)} - ${formatClock(visibleEnd)}`;
  }
  return `${formatMonthDay(visibleStart)}, ${formatClock(visibleStart)} - ${formatMonthDay(visibleEnd)}, ${formatClock(visibleEnd)}`;
}

interface ScheduleBlockProps {
  start: Date;
  end: Date;
  weekStart: Date;
  title: string;
  subtitle?: string;
  locked?: boolean;
  issue?: string | null;
  toneClassName: string;
  testId?: string;
  className?: string;
  wrapperClassName?: string;
  borderClassName?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  onPointerDown?: PointerEventHandler<HTMLButtonElement>;
}

export function ScheduleBlock({ start, end, weekStart, title, subtitle, locked, issue, toneClassName, testId, className, wrapperClassName, borderClassName = "border-slate-200", onClick, onPointerDown }: ScheduleBlockProps) {
  useLanguage();
  const { left, width } = scheduleBlockGeometry(start, end, weekStart);
  const label = subtitle ?? scheduleBlockLabel(start, end, weekStart);
  const style: CSSProperties = { left: `calc(${left}% + 3px)`, width: `calc(${width}% - 6px)` };

  return (
    <div className={`relative min-h-14 border-l ${borderClassName}${wrapperClassName ? ` ${wrapperClassName}` : ""}`} onClick={(event) => event.stopPropagation()}>
      <div className="absolute inset-0 grid grid-cols-7">
        {Array.from({ length: 7 }, (_, index) => <i key={index} className={`border-r ${borderClassName} last:border-r-0`} />)}
      </div>
      <button
        type="button"
        data-testid={testId}
        className={`absolute top-2 flex h-10 flex-col justify-center gap-0.5 touch-none select-none overflow-hidden rounded px-2 text-left text-3xs font-semibold leading-3 text-white cursor-pointer ${toneClassName}${className ? ` ${className}` : ""}`}
        style={style}
        title={`${locked ? `${t("Locked")} · ` : ""}${formatDateTime(start)} WIB - ${formatDateTime(end)} WIB${issue ? ` · ${t("Issue")}: ${issue}` : ""}`}
        onClick={onClick}
        onPointerDown={onPointerDown}
      >
        <span className="flex min-w-0 items-center gap-1">
          {locked && <LockKeyhole size={10} className="shrink-0" aria-hidden="true" />}
          <span className="truncate">{title}</span>
          {issue && <span className="sr-only">{issue}</span>}
        </span>
        {label && <span className="flex min-w-0 items-center gap-1"><span className="truncate font-normal opacity-90">{label}</span>{issue && <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-amber-200"><TriangleAlert size={10} aria-hidden="true" />{t("Issue")}</span>}</span>}
      </button>
    </div>
  );
}
