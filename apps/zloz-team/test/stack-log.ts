import { readFile } from 'node:fs/promises';

/**
 * Why a local stack did not start, taken from its log before CI discards the file.
 *
 * A worker that dies at start is reported under the first `service …:` line of its
 * stderr. That line is a standing warning about a compatibility flag, so the report
 * names the warning and not the cause. The worker's whole stderr comes along for that.
 */
export async function stackFailure(log: string, why: string) {
  const lines = (await readFile(log, 'utf8').catch(() => '')).split('\n');
  const errors = lines.filter((line) => line.includes('"level":"error"'));
  const failed = errors.flatMap((line) => /"fqn":"([^"]+)"/.exec(line)?.[1] ?? []);
  const stderr = lines.filter(
    (line) =>
      line.includes('"stream":"stderr"') && failed.some((name) => line.includes(`"fqn":"${name}"`)),
  );
  return new Error(
    [
      `Local stack ${why}.`,
      `Errors in ${log}:`,
      ...errors,
      'Standard error of the workers that failed:',
      ...stderr,
      'The end of the log:',
      ...lines.slice(-30),
    ].join('\n'),
  );
}
