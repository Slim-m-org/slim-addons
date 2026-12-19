// A short landscape screen, such as a phone on its side: sheet on the left, everything else in a column.
export const LAND = '(max-height:500px) and (orientation:landscape)';
// A narrow screen that is not on its side: everything in one column.
export const STACK = `(max-width:720px) and (not (${LAND}))`;
