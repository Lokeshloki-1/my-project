// data.js and prompt.js are plain browser scripts that hang their values on `window`
(globalThis as any).window ??= globalThis;
export {};
