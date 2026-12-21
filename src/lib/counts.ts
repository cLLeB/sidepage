// How many of something, in words: "1 table", "12 tables". Written as one piece, so that it can be said in French as one.
export const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : more}`
