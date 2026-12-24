import { build } from './tool';

/** Every file of tests asks for the same two programs: they are made here, before any of them starts */
export default async function setup(): Promise<void> { await Promise.all([build(false), build(true)]); }
