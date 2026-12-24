// Fair chance, from the computer's own source of it: every one as likely as any other.
export const chance = (below: number) => { const most = Math.floor(2 ** 32 / below) * below, box = new Uint32Array(1); do crypto.getRandomValues(box); while (box[0] >= most); return box[0] % below }
export const shuffled = <T,>(list: T[]): T[] => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = chance(i + 1); [out[i], out[j]] = [out[j], out[i]] } return out }
