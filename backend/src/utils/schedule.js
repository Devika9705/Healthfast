const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export function normalizeDateOnly(value) {
  const date = value instanceof Date ? new Date(value) : new Date(String(value))

  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date')
  }

  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export function getDateRange(value) {
  const start = normalizeDateOnly(value)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)

  return { start, end }
}

export function getDayName(value) {
  return DAY_NAMES[normalizeDateOnly(value).getUTCDay()]
}

export function parseTimeToMinutes(time) {
  const [hoursString, minutesString] = String(time).split(':')
  const hours = Number(hoursString)
  const minutes = Number(minutesString)

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    throw new Error('Invalid time value')
  }

  return hours * 60 + minutes
}

export function formatMinutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function generateSlots(workingHours, slotDuration) {
  const uniqueSlots = new Set()

  for (const interval of workingHours) {
    const intervalStart = parseTimeToMinutes(interval.startTime)
    const intervalEnd = parseTimeToMinutes(interval.endTime)

    for (let current = intervalStart; current + slotDuration <= intervalEnd; current += slotDuration) {
      uniqueSlots.add(formatMinutesToTime(current))
    }
  }

  return Array.from(uniqueSlots).sort((left, right) => left.localeCompare(right))
}