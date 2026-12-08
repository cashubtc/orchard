/** Why the view can't scan: the camera is blocked, missing or wouldn't start, or the reader didn't load */
export type ScanProblem = 'denied' | 'missing' | 'unavailable' | 'reader';

/** What the page sends the worker: where its WebAssembly is, then frame after frame */
export type ScanWorkerRequest = {wasm_url: string} | {image: ImageData};

/** What the worker sends back for a frame: the codes it read, or why it couldn't read */
export type ScanWorkerReply = {texts: string[]} | {error: string};

/** How far an animated code has been read: how many parts it has, and which are in */
export type ScanProgress = {
	parts: number;
	known: number[];
};
