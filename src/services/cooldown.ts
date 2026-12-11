export class Cooldowns {
  private entries = new Map<string, number>();
  take(key: string, seconds: number) {
    const now = Date.now(),
      until = this.entries.get(key) ?? 0;
    if (until > now) return Math.ceil((until - now) / 1000);
    this.entries.set(key, now + seconds * 1000);
    return 0;
  }
}
