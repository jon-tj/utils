/** "3 minutes" (rounded up), or "42 seconds" in the last minute. */
export function formatRemaining(seconds) {
    const [count, unit] = seconds < 60 ? [seconds, 'second'] : [Math.ceil(seconds / 60), 'minute'];
    return `${count} ${unit}${count === 1 ? '' : 's'}`;
}
