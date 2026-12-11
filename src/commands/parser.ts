export type ParsedCommand = { name: string; args: string };
export function parseCommand(
  body: string,
  prefix: string,
): ParsedCommand | undefined {
  if (!body.trimStart().startsWith(prefix)) return;
  const [name, ...rest] = body
    .trimStart()
    .slice(prefix.length)
    .trim()
    .split(/\s+/);
  return name ? { name: name.toLowerCase(), args: rest.join(" ") } : undefined;
}
