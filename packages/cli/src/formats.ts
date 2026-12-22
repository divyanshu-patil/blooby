import { exportTo, type Made, type OpenFile } from './studio';

/** The one way to make a file of any format (names.ts lists them). */
export const makeFile = (o: OpenFile, format: string, out: string | undefined, a: Record<string, unknown>, strict?: boolean): Promise<Made> => exportTo(o, format, out, a, strict);
