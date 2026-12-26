import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from './Clock.module.css'
import { PopupBackdrop } from '../panel/PanelPopup'
import { useSettings } from '../../hooks/useSettings'

const MONTHS = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const startOfDay = (date) => {
    const result = new Date(date)
    result.setHours(0, 0, 0, 0)
    return result
}

const isSameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime()

const addDays = (date, amount) => {
    const result = new Date(date)
    result.setDate(result.getDate() + amount)
    return result
}

const addMonths = (date, amount) => {
    const result = new Date(date)
    result.setDate(1)
    result.setMonth(result.getMonth() + amount)
    const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0)
    result.setDate(Math.min(date.getDate(), lastDay.getDate()))
    return result
}

const addYears = (date, amount) => addMonths(date, amount * 12)

const buildCalendar = (viewDate) => {
    const firstOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1)
    const startOffset = firstOfMonth.getDay()
    const firstVisibleDate = addDays(firstOfMonth, -startOffset)
    const lastOfMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0)
    const weeks = []

    let currentWeekStartDate = firstVisibleDate

    while (true) {
        const days = []
        for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
            const date = addDays(currentWeekStartDate, dayIndex)
            days.push({
                date,
                inCurrentMonth: date.getMonth() === viewDate.getMonth()
            })
        }
        weeks.push(days)

        currentWeekStartDate = addDays(currentWeekStartDate, 7)
        if (currentWeekStartDate > lastOfMonth || weeks.length >= 6) {
            break
        }
    }
    return weeks
}

const usePrefersReducedMotion = () => {
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined
        const media = window.matchMedia('(prefers-reduced-motion: reduce)')
        const update = () => setPrefersReducedMotion(media.matches)
        update()
        if (media.addEventListener) {
            media.addEventListener('change', update)
        } else {
            media.addListener(update)
        }
        return () => {
            if (media.removeEventListener) {
                media.removeEventListener('change', update)
            } else {
                media.removeListener(update)
            }
        }
    }, [])

    return prefersReducedMotion
}

const formatDisplayTime = ({ currentTime, onlyDay, onlyTime, timeFormatter }) => {
    if (!currentTime) return ''
    const day = DAYS[currentTime.getDay()]
    const month = MONTHS[currentTime.getMonth()]
    const date = currentTime.getDate()
    const timeString = timeFormatter.format(currentTime)

    if (onlyTime) {
        return timeString
    }

    const dayString = `${day} ${month} ${date}`

    if (onlyDay) {
        return dayString
    }

    return `${dayString} ${timeString}`
}

const Clock = ({
    onlyDay = false,
    onlyTime = false,
    showCalendar = false,
    variant = 'default',
    isOpen: controlledOpen,
    onToggle
}) => {
    const { workspacePreferences } = useSettings()
    const hour12 = workspacePreferences.clockFormat === 'system' ? undefined : workspacePreferences.clockFormat === '12'
    const showSeconds = workspacePreferences.showSeconds
    const [currentTime, setCurrentTime] = useState(null)
    const [internalOpen, setInternalOpen] = useState(false)

    const isControlled = typeof controlledOpen === 'boolean'
    const isOpen = isControlled ? controlledOpen : internalOpen

    const setIsOpen = useCallback((value) => {
        if (isControlled) {
            const next = typeof value === 'function' ? value(isOpen) : value
            if (next !== isOpen && onToggle) {
                onToggle(next)
            }
        } else {
            setInternalOpen(value)
        }
    }, [isControlled, isOpen, onToggle])
    const [viewDate, setViewDate] = useState(() => new Date())
    const [focusedDate, setFocusedDate] = useState(() => new Date())
    const prefersReducedMotion = usePrefersReducedMotion()
    const buttonRef = useRef(null)
    const popoverRef = useRef(null)
    const activeCellRef = useRef(null)
    const headingId = useId()
    const popoverId = `${headingId}-popover`
    const [canUsePortal, setCanUsePortal] = useState(false)
    const [popoverStyles, setPopoverStyles] = useState({})
    const popoverPositioned = typeof popoverStyles.top === 'number'

    useEffect(() => {
        let timer
        const interval = showSeconds ? 1000 : 60000
        const update = () => {
            clearTimeout(timer)
            if (document.hidden) return
            setCurrentTime(new Date())
            timer = setTimeout(update, interval - Date.now() % interval)
        }
        update()
        document.addEventListener('visibilitychange', update)
        return () => {
            clearTimeout(timer)
            document.removeEventListener('visibilitychange', update)
        }
    }, [showSeconds])

    // Start at today when opened, not on each clock tick. Navigation and keyboard
    // focus must remain stable while seconds, midnight, or visibility change.
    useEffect(() => {
        if (!isOpen) return
        const today = new Date()
        setViewDate(new Date(today.getFullYear(), today.getMonth(), 1))
        setFocusedDate(today)
    }, [isOpen])

    useEffect(() => {
        if (!isOpen) return undefined
        const handleClick = (event) => {
            if (event.target?.hasAttribute?.('data-panel-backdrop')) return
            if (popoverRef.current?.contains(event.target)) return
            if (buttonRef.current?.contains(event.target)) return
            setIsOpen(false)
        }
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setIsOpen(false)
                if (buttonRef.current) {
                    buttonRef.current.focus({ preventScroll: prefersReducedMotion })
                }
            }
        }
        document.addEventListener('pointerdown', handleClick, true)
        document.addEventListener('focusin', handleClick)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('pointerdown', handleClick, true)
            document.removeEventListener('focusin', handleClick)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [isOpen, prefersReducedMotion, setIsOpen])

    useEffect(() => {
        // The portal is hidden until measured. Focus only after its visible commit;
        // a position change alone must not steal focus from month controls.
        if (!isOpen || !popoverPositioned) return
        if (activeCellRef.current) {
            activeCellRef.current.focus({ preventScroll: prefersReducedMotion })
        }
    }, [isOpen, popoverPositioned, viewDate, focusedDate, prefersReducedMotion])

    useEffect(() => {
        if (typeof window === 'undefined') return undefined
        setCanUsePortal(true)
        return undefined
    }, [])

    useEffect(() => {
        if (!isOpen) {
            setPopoverStyles({})
            return undefined
        }
        if (typeof window === 'undefined') {
            return undefined
        }
        const margin = 3

        const updatePosition = () => {
            const button = buttonRef.current
            const popover = popoverRef.current
            if (!button || !popover) return

            const buttonRect = button.getBoundingClientRect()
            const popoverRect = popover.getBoundingClientRect()

            const viewportWidth = window.innerWidth

            const top = buttonRect.bottom + 1
            let left = buttonRect.right - popoverRect.width

            const horizontalMargin = margin
            if (left < horizontalMargin) {
                left = horizontalMargin
            }
            if (left + popoverRect.width > viewportWidth - horizontalMargin) {
                left = Math.max(horizontalMargin, viewportWidth - horizontalMargin - popoverRect.width)
            }

            setPopoverStyles({
                position: 'fixed',
                top,
                left,
                zIndex: 261
            })
        }

        const animationFrame = window.requestAnimationFrame(updatePosition)
        window.addEventListener('resize', updatePosition)
        window.addEventListener('scroll', updatePosition, true)

        return () => {
            window.cancelAnimationFrame(animationFrame)
            window.removeEventListener('resize', updatePosition)
            window.removeEventListener('scroll', updatePosition, true)
        }
    }, [isOpen, viewDate, focusedDate])

    const headingFormatter = useMemo(
        () =>
            new Intl.DateTimeFormat(undefined, {
                month: 'long',
                year: 'numeric'
            }),
        []
    )

    const headingLabel = useMemo(() => headingFormatter.format(viewDate), [headingFormatter, viewDate])

    const weeks = useMemo(() => (isOpen ? buildCalendar(viewDate) : []), [isOpen, viewDate])

    const friendlyDateFormatter = useMemo(
        () =>
            new Intl.DateTimeFormat(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric'
            }),
        []
    )

    const friendlyTimeFormatter = useMemo(
        () =>
            new Intl.DateTimeFormat(undefined, {
                hour: '2-digit',
                minute: '2-digit',
                second: showSeconds ? '2-digit' : undefined,
                hour12
            }),
        [hour12, showSeconds]
    )

    const timeFormatter = useMemo(
        () =>
            new Intl.DateTimeFormat(undefined, {
                hour: showSeconds ? '2-digit' : 'numeric',
                minute: '2-digit',
                second: showSeconds ? '2-digit' : undefined,
                hour12
            }),
        [hour12, showSeconds]
    )

    const handleToggle = useCallback(() => {
        setIsOpen((open) => !open)
    }, [setIsOpen])

    const handleClose = useCallback(() => {
        setIsOpen(false)
        buttonRef.current?.focus({ preventScroll: true })
    }, [setIsOpen])

    const handleMonthChange = useCallback((offset) => {
        setViewDate((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1))
        setFocusedDate((current) => addMonths(current, offset))
    }, [])

    const handleToday = useCallback(() => {
        if (!currentTime) return
        const today = new Date(currentTime)
        setViewDate(new Date(today.getFullYear(), today.getMonth(), 1))
        setFocusedDate(today)
    }, [currentTime])

    const handleDayKeyDown = useCallback((event, date) => {
        let nextDate = null
        switch (event.key) {
            case 'ArrowRight':
                nextDate = addDays(date, 1)
                break
            case 'ArrowLeft':
                nextDate = addDays(date, -1)
                break
            case 'ArrowDown':
                nextDate = addDays(date, 7)
                break
            case 'ArrowUp':
                nextDate = addDays(date, -7)
                break
            case 'Home':
                nextDate = addDays(date, -date.getDay())
                break
            case 'End':
                nextDate = addDays(date, 6 - date.getDay())
                break
            case 'PageUp':
                nextDate = event.shiftKey ? addYears(date, -1) : addMonths(date, -1)
                break
            case 'PageDown':
                nextDate = event.shiftKey ? addYears(date, 1) : addMonths(date, 1)
                break
            case 'Enter':
            case ' ': // modern browsers use a single space
            case 'Spacebar': { // fallback for older browsers
                event.preventDefault()
                setIsOpen(false)
                if (buttonRef.current) {
                    buttonRef.current.focus({ preventScroll: prefersReducedMotion })
                }
                return
            }
            default:
                return
        }
        if (nextDate) {
            event.preventDefault()
            setFocusedDate(nextDate)
            if (nextDate.getMonth() !== viewDate.getMonth() || nextDate.getFullYear() !== viewDate.getFullYear()) {
                setViewDate(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1))
            }
        }
    }, [prefersReducedMotion, viewDate, setIsOpen])

    const handleDayClick = handleClose

    const displayTime = useMemo(
        () =>
            formatDisplayTime({
                currentTime,
                onlyDay,
                onlyTime,
                timeFormatter
            }),
        [currentTime, onlyDay, onlyTime, timeFormatter]
    )

    const friendlyDateLabel = useMemo(() => (currentTime ? friendlyDateFormatter.format(currentTime) : ''), [currentTime, friendlyDateFormatter])

    const friendlyTimeLabel = useMemo(() => (currentTime ? friendlyTimeFormatter.format(currentTime) : ''), [currentTime, friendlyTimeFormatter])

    const popoverStyle = isOpen
        ? {
            ...popoverStyles,
            // Visibility must change immediately before focus; only visual properties
            // may transition, otherwise the first focused day remains hidden at t=0.
            transitionProperty: 'opacity, transform',
            visibility: popoverPositioned ? 'visible' : 'hidden'
        }
        : popoverStyles

    const popoverNode = (
        <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-modal="false"
            aria-label="Calendar"
            className={styles.calendar}
            style={popoverStyle}
        >
            <div className="mb-2 flex items-center justify-between px-1">
                <div className="flex flex-col">
                    <span className="text-xs text-white/80">{friendlyDateLabel}</span>
                    <span id={headingId} aria-live="polite" className="text-base font-semibold tracking-tight text-white">{headingLabel}</span>
                    <span className="text-xs font-medium tracking-tight text-white/60">{friendlyTimeLabel}</span>
                </div>
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => handleMonthChange(-1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-white/10 text-lg text-white/80 transition-colors hover:border-white/30 hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                        aria-label="Previous month"
                    >
                        ‹
                    </button>
                    <button
                        type="button"
                        onClick={() => handleMonthChange(1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-white/10 text-lg text-white/80 transition-colors hover:border-white/30 hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                        aria-label="Next month"
                    >
                        ›
                    </button>
                </div>
            </div>
            <table
                role="grid"
                aria-labelledby={headingId}
                className="w-full border-collapse text-center"
            >
                <thead>
                    <tr role="row">
                        {DAYS.map((day) => (
                            <th key={day} scope="col" className="pb-2 text-xs font-medium text-white/80">
                                {day}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {weeks.map((week) => (
                        <tr key={`week-${week[0].date.toISOString()}`} role="row">
                            {week.map(({ date, inCurrentMonth }) => {
                                const isToday = currentTime && isSameDay(date, currentTime)
                                const isFocused = isSameDay(date, focusedDate)
                                return (
                                    <td
                                        key={date.toISOString()}
                                        role="gridcell"
                                        aria-selected={isFocused}
                                        className="p-0"
                                    >
                                        <button
                                            type="button"
                                            aria-label={friendlyDateFormatter.format(date)}
                                            onClick={handleDayClick}
                                            onKeyDown={(event) => handleDayKeyDown(event, date)}
                                            className={`flex h-8 w-full items-center justify-center rounded-sm text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${inCurrentMonth ? 'text-white' : 'text-white/65'
                                                } ${isToday
                                                    ? 'bg-blue-600 text-white'
                                                    : isFocused
                                                        ? 'bg-white/20 text-white'
                                                        : 'hover:bg-white/10'
                                                }`}
                                            tabIndex={isFocused ? 0 : -1}
                                            ref={isFocused ? activeCellRef : null}
                                        >
                                            {date.getDate()}
                                        </button>
                                    </td>
                                )
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="mt-2 flex items-center justify-between">
                <button
                    type="button"
                    onClick={handleToday}
                    className="rounded-sm bg-blue-600 px-3 py-1 hover:bg-blue-500"
                >
                    Today
                </button>
                <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-sm border border-white/20 px-3 py-1 hover:bg-white/10"
                >
                    Close
                </button>
            </div>
        </div>
    )

    if (!currentTime) {
        return <span suppressHydrationWarning></span>
    }

    const shouldRenderButton = showCalendar || (!onlyDay && !onlyTime)

    if (!shouldRenderButton) {
        return <span suppressHydrationWarning>{displayTime}</span>
    }

    const isMinimal = variant === 'minimal'

    const buttonClassName = isMinimal
        ? styles.trigger
        : 'group flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-left text-sm font-medium text-white shadow-sm transition-colors duration-200 hover:border-white/20 hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900'

    const textClassName = isMinimal
        ? 'whitespace-nowrap'
        : 'truncate text-xs md:text-sm tracking-tight'

    return (
        <div className={`relative inline-flex items-center ${isMinimal ? 'h-full shrink-0 justify-end' : ''}`} suppressHydrationWarning>
            <button
                type="button"
                ref={buttonRef}
                onClick={handleToggle}
                className={buttonClassName}
                aria-haspopup="dialog"
                title={friendlyDateLabel}
                aria-expanded={isOpen}
                aria-controls={popoverId}
            >
                <span className={textClassName}>
                    {displayTime}
                </span>
                {showCalendar && !isMinimal ? (
                    <span
                        aria-hidden
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500/80 text-[0.6rem] font-semibold text-slate-950 shadow ring-1 ring-white/40 transition-transform duration-200 group-hover:scale-105"
                    >
                        ☰
                    </span>
                ) : null}
            </button>
            {isOpen && <PopupBackdrop close={handleClose} />}
            {isOpen
                ? canUsePortal && typeof document !== 'undefined'
                    ? createPortal(popoverNode, document.body)
                    : popoverNode
                : null}
        </div>
    )
}

export default Clock
